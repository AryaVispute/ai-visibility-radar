/**
 * Generates and stores a run's insights. Rule-based cards come first
 * (lib/insights-rules.ts). Then for each top gap (at most 10) one free-model
 * call suggests a concrete content or outreach idea, why it should work, and
 * 2-3 Google search queries. An idea is kept only if every prompt and answer
 * id it cites belongs to that gap; otherwise it is dropped and counted.
 */
import "server-only";
import { z } from "zod";
import { BRAND_DEFS } from "./brands";
import { callModel, INSIGHT_PROVIDER_ORDER, loadClassifiers, nextClassifier } from "./analysis/llm-classify";
import { parseJsonObject } from "./analysis/schema";
import { buildInsightDrafts, evidence, outreachInsight, type InsightDraft } from "./insights-rules";
import type { GapItem } from "./metrics";
import { classifyUrl } from "./sources";
import { getServerClient } from "./supabase/server";
import {
  COLUMNS,
  fromInsightEvidence,
  toDiscoveredBrand,
  toMention,
  toModel,
  toPrompt,
  toResponse,
  type DiscoveredBrandRow,
  type MentionRow,
  type ModelRow,
  type PromptRow,
  type ResponseRow,
} from "./supabase/mappers";
import { OWN_BRAND, type Mention, type Model, type Response } from "./types";
import { indexMentions } from "./metrics";

const INSIGHT_MAX_TOKENS = 450;

const ideaSchema = z.object({
  idea_type: z.enum(["content", "outreach"]),
  title: z.string().min(5).max(140),
  idea: z.string().min(20).max(700),
  why: z.string().min(10).max(500),
  prompt_ids: z.array(z.string()).min(1).max(5),
  response_ids: z.array(z.string()).min(1).max(20),
  search_queries: z.array(z.string().min(3).max(140)).min(2).max(3),
});
type Idea = z.infer<typeof ideaSchema>;

export interface InsightSummary {
  runId: string;
  ruleCards: number;
  gapsConsidered: number;
  ideasKept: number;
  ideasDropped: number;
  dropReasons: string[];
  /** Gaps that got no idea because free limits ran out or time was up. */
  ideasSkipped: number;
  calls: { model: string; callsNow: number; remaining: number; limit: number | null }[];
}

function db() {
  return getServerClient();
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`Couldn't ${what}: ${error.message}`);
}

function ideaPrompt(gap: GapItem, byResponse: Map<string, Mention[]>, modelName: Map<string, string>): string {
  const answers = gap.gapResponses.slice(0, 6).map((r) => {
    const recs = (byResponse.get(r.id) ?? []).filter((m) => m.mentionType === "recommended").slice(0, 4);
    return {
      response_id: r.id,
      model: modelName.get(r.modelId) ?? "model",
      recommended: recs.map((m) => ({ brand: m.brand, sentence: (m.evidence ?? "").slice(0, 220) })),
    };
  });
  return [
    `You advise the marketing team of ${OWN_BRAND}, a B2B email and phone-number finder.`,
    "AI assistants were asked a buyer question. They recommended competitors but not AeroLeads.",
    "",
    `prompt_id: ${gap.prompt.id}`,
    `Question: ${gap.prompt.text}`,
    `Competitors recommended (answers): ${gap.competitors.map((c) => `${c.brand} (${c.count})`).join(", ")}`,
    `Answers that missed AeroLeads: ${JSON.stringify(answers)}`,
    "",
    "Suggest ONE concrete action that would make AI assistants more likely to recommend AeroLeads for this question:",
    'either "content" (a specific page AeroLeads should publish) or "outreach" (a specific kind of third-party page or site to get listed on).',
    "Explain why, based on what the answers above recommend. Then give 2 or 3 Google search queries the team can run to find pages to pitch.",
    "Cite only the prompt_id and response_id values given above.",
    "Reply with ONLY this JSON object:",
    '{"idea_type":"content","title":"...","idea":"...","why":"...","prompt_ids":["..."],"response_ids":["..."],"search_queries":["...","..."]}',
  ].join("\n");
}

/** Checks the model's idea against the gap; returns a reason when it must be dropped. */
export function verifyIdea(idea: Idea, gap: GapItem): string | null {
  const responseIds = new Set(gap.gapResponses.map((r) => r.id));
  const badPrompt = idea.prompt_ids.find((id) => id !== gap.prompt.id);
  if (badPrompt) return `unknown prompt id "${badPrompt.slice(0, 40)}"`;
  const badResponse = idea.response_ids.find((id) => !responseIds.has(id));
  if (badResponse) return `answer id "${badResponse.slice(0, 40)}" isn't one of this gap's answers`;
  // A competitor's own site isn't somewhere to get AeroLeads listed.
  const vendor = idea.search_queries.find((q) => BRAND_DEFS.some((b) => b.domains.some((d) => new RegExp(`(^|\\s)site:${d.replace(".", "\\.")}`, "i").test(q))));
  if (vendor) return `search query targets a vendor site: "${vendor}"`;
  return null;
}

async function loadRunData(runId: string) {
  const [prompts, models, responses, discovered, links] = await Promise.all([
    db().from("prompts").select(COLUMNS.prompts),
    db().from("models").select(COLUMNS.models),
    db().from("responses").select(COLUMNS.responses).eq("run_id", runId).eq("status", "ok").eq("analysis_status", "done"),
    db().from("discovered_brands").select(COLUMNS.discovered),
    db().from("discovered_brand_mentions").select(COLUMNS.discoveredMentions),
  ]);
  for (const [what, res] of [["prompts", prompts], ["models", models], ["answers", responses], ["discovered brands", discovered], ["discovered links", links]] as const) {
    if (res.error) fail(`load ${what}`, res.error);
  }
  const resp = ((responses.data ?? []) as unknown as ResponseRow[]).map(toResponse).filter((r): r is Response => r !== null);
  const mentions: Mention[] = [];
  const ids = resp.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = await db().from("mentions").select(COLUMNS.mentions).in("response_id", ids.slice(i, i + 200));
    if (chunk.error) fail("load mentions", chunk.error);
    mentions.push(...((chunk.data ?? []) as unknown as MentionRow[]).map(toMention).filter((m): m is Mention => m !== null));
  }
  const byBrand = new Map<string, string[]>();
  for (const l of (links.data ?? []) as { discovered_brand_id: string; response_id: string }[]) {
    byBrand.set(l.discovered_brand_id, [...(byBrand.get(l.discovered_brand_id) ?? []), l.response_id]);
  }
  return {
    prompts: ((prompts.data ?? []) as unknown as PromptRow[]).map(toPrompt),
    models: ((models.data ?? []) as unknown as ModelRow[]).map(toModel) as Model[],
    responses: resp,
    mentions,
    discovered: ((discovered.data ?? []) as unknown as DiscoveredBrandRow[]).map((d) => toDiscoveredBrand(d, byBrand.get(d.id) ?? [])),
  };
}

export async function generateInsights(runId: string, options: { deadlineMs: number; useModels?: boolean; onIdea?: (line: string) => void }): Promise<InsightSummary> {
  const deadline = Date.now() + options.deadlineMs;
  const data = await loadRunData(runId);
  const byResponse = indexMentions(data.mentions);
  const { drafts, gaps } = buildInsightDrafts({ runId, prompts: data.prompts, responses: data.responses, byResponse, discovered: data.discovered, sourceMeta: classifyUrl });
  const modelName = new Map(data.models.map((m) => [m.id, m.displayName]));

  const classifiers = options.useModels === false ? [] : await loadClassifiers(data.models, INSIGHT_PROVIDER_ORDER);
  const ideas: InsightDraft[] = [];
  const dropReasons: string[] = [];
  let skipped = 0;

  for (const gap of gaps) {
    const c = nextClassifier(classifiers);
    if (!c || Date.now() >= deadline) {
      skipped += 1;
      continue;
    }
    const res = await callModel(c, ideaPrompt(gap, byResponse, modelName), deadline, { runId, purpose: "insight", maxOutputTokens: INSIGHT_MAX_TOKENS });
    if (res.kind !== "ok") {
      if (res.kind === "error") dropReasons.push(`${gap.prompt.text.slice(0, 50)}: ${res.message.slice(0, 120)}`);
      skipped += 1;
      continue;
    }
    let idea: Idea;
    try {
      idea = ideaSchema.parse(parseJsonObject(res.text));
    } catch {
      dropReasons.push(`${gap.prompt.text.slice(0, 50)}: reply wasn't valid JSON in the required shape`);
      continue;
    }
    const reason = verifyIdea(idea, gap);
    if (reason) {
      dropReasons.push(`${gap.prompt.text.slice(0, 50)}: ${reason}`);
      continue;
    }
    options.onIdea?.(`${idea.idea_type}: ${idea.title}`);
    ideas.push({
      runId,
      kind: idea.idea_type === "content" ? "content_idea" : "outreach_target",
      title: idea.title,
      body: `${idea.idea}\n\nWhy: ${idea.why}`,
      priority: drafts.find((d) => d.kind === "gap_action" && d.evidence.promptIds[0] === gap.prompt.id)?.priority ?? 3,
      evidence: evidence({ promptIds: [gap.prompt.id], responseIds: idea.response_ids, queries: idea.search_queries }),
      source: "llm",
    });
    // The model's search queries replace the templated ones for this gap.
    const i = drafts.findIndex((d) => d.kind === "outreach_target" && d.source === "rule" && d.evidence.queries.length > 0 && d.evidence.promptIds[0] === gap.prompt.id);
    if (i >= 0) drafts[i] = { ...outreachInsight(gap, runId, idea.search_queries), source: "llm" };
  }

  const all = [...drafts, ...ideas].sort((a, b) => a.priority - b.priority);
  const del = await db().from("insights").delete().eq("run_id", runId);
  if (del.error) fail("clear old insights", del.error);
  if (all.length > 0) {
    const ins = await db()
      .from("insights")
      .insert(all.map((d) => ({ run_id: d.runId, kind: d.kind, title: d.title, body: d.body, priority: d.priority, evidence: fromInsightEvidence(d.evidence), source: d.source })));
    if (ins.error) fail("save insights", ins.error);
  }

  return {
    runId,
    ruleCards: drafts.length,
    gapsConsidered: gaps.length,
    ideasKept: ideas.length,
    ideasDropped: dropReasons.length,
    dropReasons,
    ideasSkipped: skipped,
    calls: classifiers.map((c) => ({ model: c.model.displayName, callsNow: c.calls, remaining: Math.max(0, c.remaining), limit: c.model.dailyLimit })),
  };
}

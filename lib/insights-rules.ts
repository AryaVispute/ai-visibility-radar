/**
 * Deterministic insights, computed from analyzed answers with no AI: the top
 * gaps and who wins them, Google searches to find outreach targets, discovered
 * brands by count, and domains of links the models wrote. Pure, so mock mode
 * and lib/insights.ts (which adds free-model ideas and stores them) share it.
 */
import { BRAND_DEFS } from "./brands";
import { domainOf, gapList, type GapItem } from "./metrics";
import { isOutreachKind, type SourceMeta } from "./sources";
import { OWN_BRAND, type DiscoveredBrand, type Insight, type InsightEvidence, type Mention, type Prompt, type Response } from "./types";

export type InsightDraft = Omit<Insight, "id" | "createdAt">;

/** Gaps that get their own insight cards (and at most one free-model call each). */
export const MAX_GAP_INSIGHTS = 10;
const MAX_NEW_COMPETITORS = 8;
const MAX_LINK_DOMAINS = 8;

export interface InsightInput {
  runId: string;
  prompts: Prompt[];
  /** Analyzed answers in scope (status ok). */
  responses: Response[];
  byResponse: Map<string, Mention[]>;
  discovered: DiscoveredBrand[];
  sourceMeta: (url: string) => SourceMeta;
}

export function evidence(partial: Partial<InsightEvidence>): InsightEvidence {
  return { promptIds: partial.promptIds ?? [], responseIds: partial.responseIds ?? [], urls: partial.urls ?? [], queries: partial.queries ?? [] };
}

/** Priority 1 (most urgent) to 5, from how many answers missed AeroLeads. */
function gapPriority(gap: GapItem): number {
  const n = gap.gapResponses.length;
  return n >= 4 ? 1 : n === 3 ? 2 : n === 2 ? 3 : 4;
}

/** Short topic for search queries: the prompt without question filler, trimmed. */
export function topicOf(prompt: string): string {
  return prompt
    .replace(/[?!.]+$/, "")
    .replace(/^(what's|what is|what are|which|how do i|how can i|how to|is there|recommend|can you recommend|best way to)\s+/i, "")
    .split(/\s+/)
    .slice(0, 10)
    .join(" ");
}

/** Google searches to find pages worth pitching for this gap (searches, not found sites). */
export function searchQueries(gap: GapItem): string[] {
  const [first, second] = gap.competitors.map((c) => c.brand);
  const topic = topicOf(gap.prompt.text);
  const queries = [`"${topic}" best tools`];
  const ownDomain = BRAND_DEFS.find((b) => b.name === first)?.domains[0];
  if (first) queries.push(`"${first} alternatives"${ownDomain ? ` -site:${ownDomain}` : ""}`);
  if (first && second) queries.push(`"${first} vs ${second}" review`);
  return queries.slice(0, 3);
}

export function gapInsight(gap: GapItem, runId: string): InsightDraft {
  const names = gap.competitors.slice(0, 3).map((c) => `${c.brand} (${c.count})`).join(", ");
  return {
    runId,
    kind: "gap_action",
    title: `Missing from “${gap.prompt.text}”`,
    body: `${gap.gapResponses.length} of ${gap.totalResponses} answers recommended two or more competitors but not ${OWN_BRAND}. Recommended instead: ${names}.`,
    priority: gapPriority(gap),
    evidence: evidence({ promptIds: [gap.prompt.id], responseIds: gap.gapResponses.map((r) => r.id), urls: [...new Set(gap.gapResponses.flatMap((r) => r.citedUrls))] }),
    source: "rule",
  };
}

export function outreachInsight(gap: GapItem, runId: string, queries = searchQueries(gap), body?: string): InsightDraft {
  return {
    runId,
    kind: "outreach_target",
    title: `Find pages to pitch for “${topicOf(gap.prompt.text)}”`,
    body: body ?? `Search Google for listicles and reviews that rank ${gap.competitors.slice(0, 2).map((c) => c.brand).join(" and ")} for this question, then ask the authors to include ${OWN_BRAND}. These are search queries to run, not sites we found.`,
    priority: Math.min(5, gapPriority(gap) + 1),
    evidence: evidence({ promptIds: [gap.prompt.id], responseIds: gap.gapResponses.map((r) => r.id), queries }),
    source: "rule",
  };
}

export function buildInsightDrafts(input: InsightInput): { drafts: InsightDraft[]; gaps: GapItem[] } {
  const gaps = gapList(input.prompts, input.responses, input.byResponse).slice(0, MAX_GAP_INSIGHTS);
  const drafts: InsightDraft[] = [];

  for (const gap of gaps) {
    drafts.push(gapInsight(gap, input.runId), outreachInsight(gap, input.runId));
  }

  // Untracked tools the models recommend, by number of answers (in this run's scope).
  const inScope = new Set(input.responses.map((r) => r.id));
  const promptOf = new Map(input.responses.map((r) => [r.id, r.promptId]));
  const discovered = input.discovered
    .map((d) => ({ ...d, scoped: d.responseIds.filter((id) => inScope.has(id)) }))
    .filter((d) => d.scoped.length > 0)
    .sort((a, b) => b.scoped.length - a.scoped.length || a.name.localeCompare(b.name))
    .slice(0, MAX_NEW_COMPETITORS);
  for (const d of discovered) {
    drafts.push({
      runId: input.runId,
      kind: "new_competitor",
      title: `${d.name} is being recommended`,
      body: `${d.name} isn't tracked, but ${d.scoped.length} answer${d.scoped.length === 1 ? "" : "s"} recommended it. Consider tracking it and checking how it positions against ${OWN_BRAND}.`,
      priority: d.scoped.length >= 5 ? 2 : d.scoped.length >= 2 ? 3 : 5,
      evidence: evidence({ promptIds: [...new Set(d.scoped.map((id) => promptOf.get(id)!))], responseIds: d.scoped }),
      source: "rule",
    });
  }

  // Domains the models linked to; listicles and review sites rank higher as outreach targets.
  const byDomain = new Map<string, { urls: Set<string>; responses: Set<string>; prompts: Set<string>; meta: SourceMeta }>();
  for (const r of input.responses) {
    for (const url of r.citedUrls) {
      const meta = input.sourceMeta(url);
      // Vendor sites (ours and competitors') aren't outreach targets.
      if (meta.kind === "vendor") continue;
      const domain = domainOf(url);
      const entry = byDomain.get(domain) ?? { urls: new Set(), responses: new Set(), prompts: new Set(), meta };
      entry.urls.add(url);
      entry.responses.add(r.id);
      entry.prompts.add(r.promptId);
      byDomain.set(domain, entry);
    }
  }
  [...byDomain]
    .sort((a, b) => b[1].responses.size - a[1].responses.size)
    .slice(0, MAX_LINK_DOMAINS)
    .forEach(([domain, e]) => {
      drafts.push({
        runId: input.runId,
        kind: "outreach_target",
        title: `Models link to ${domain}`,
        body: `${e.responses.size} answer${e.responses.size === 1 ? "" : "s"} linked to ${domain}. Check whether these pages list ${OWN_BRAND}; if not, pitch the author. Links are as the models wrote them and may be outdated.`,
        priority: (isOutreachKind(e.meta.kind) ? 2 : 3) + (e.responses.size >= 3 ? 0 : 2),
        evidence: evidence({ promptIds: [...e.prompts], responseIds: [...e.responses], urls: [...e.urls] }),
        source: "rule",
      });
    });

  return { drafts: drafts.sort((a, b) => a.priority - b.priority), gaps };
}

/** Gives drafts stable ids so mock mode can render them like stored insights. */
export function draftsAsInsights(drafts: InsightDraft[], createdAt: string): Insight[] {
  return drafts.map((d, i) => ({ ...d, id: `${d.runId}-insight-${i + 1}`, createdAt }));
}

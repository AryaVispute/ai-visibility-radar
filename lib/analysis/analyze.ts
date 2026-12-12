/**
 * Analyzes a run's answers: rule extraction, free-model classification,
 * verification, then writes mentions and discovered brands. Resumable: only
 * answers with analysis_status pending/error are picked up, so calling it again
 * continues. When the free models hit their daily limits, the rest stay pending.
 */
import "server-only";
import type { BrandDef } from "../brands";
import { getServerClient } from "../supabase/server";
import { requestsToday } from "../usage";
import { COLUMNS, toModel, type ModelRow } from "../supabase/mappers";
import type { Brand, Model } from "../types";
import { classify, loadClassifiers, type Classifier } from "./llm-classify";
import { extractMentions } from "./rule-extract";
import { verifyClassification, type RejectionReason } from "./verify";

export interface AnalysisProgress {
  runId: string;
  /** Answers with text in this run (API ok + manual). */
  total: number;
  done: number;
  pending: number;
  error: number;
  /** Analyzed answers that hit the output-token cap. */
  truncatedAnalyzed: number;
  /** This invocation only. */
  analyzedNow: number;
  mentionsFound: number;
  rejectedClaims: number;
  rejectedByReason: Partial<Record<RejectionReason, number>>;
  newBrands: string[];
  calls: { model: string; provider: string; used: number; limit: number | null; callsNow: number }[];
  /** Why this invocation stopped early, if it did. */
  stoppedReason: string | null;
}

export interface AnalyzeEvent {
  done: number;
  total: number;
  model: string;
  prompt: string;
  brands: number;
  rejected: number;
  status: "done" | "error";
  note?: string;
}

export class AnalysisBusyError extends Error {
  constructor() {
    super("This run is being processed or analyzed right now. Try again in a minute.");
    this.name = "AnalysisBusyError";
  }
}

function db() {
  return getServerClient();
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`Couldn't ${what}: ${error.message}`);
}

interface BrandRow {
  id: string;
  name: Brand;
  aliases: string[];
  domains: string[];
  is_target: boolean;
}

async function loadBrands(): Promise<{ defs: BrandDef[]; ids: Map<Brand, string> }> {
  const { data, error } = await db().from("brands").select("id, name, aliases, domains, is_target").eq("is_tracked", true);
  if (error) fail("load brands (did you run migration 0004?)", error);
  const rows = (data ?? []) as BrandRow[];
  return {
    defs: rows.map((r) => ({ name: r.name, aliases: r.aliases, domains: r.domains, isTarget: r.is_target })),
    ids: new Map(rows.map((r) => [r.name, r.id])),
  };
}

async function acquireLease(runId: string, deadline: number) {
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("runs")
    .update({ locked_until: new Date(deadline + 5 * 60_000).toISOString() })
    .eq("id", runId)
    .or(`locked_until.is.null,locked_until.lt.${now}`)
    .select("id");
  if (error) fail("lock the run", error);
  if ((data ?? []).length === 0) {
    const exists = await db().from("runs").select("id").eq("id", runId).maybeSingle();
    if (!exists.data) throw new Error("Run not found.");
    throw new AnalysisBusyError();
  }
}

async function releaseLease(runId: string) {
  await db().from("runs").update({ locked_until: null }).eq("id", runId);
}

interface PendingResponse {
  id: string;
  raw_text: string;
  model_id: string;
  prompt_id: string | null;
}

/** Records one discovered (untracked) brand for an answer; returns true if the brand is new. */
async function recordDiscovered(name: string, responseId: string): Promise<boolean> {
  const key = name.toLowerCase();
  const inserted = await db()
    .from("discovered_brands")
    .upsert({ name, name_key: key, first_seen_response_id: responseId, count: 0 }, { onConflict: "name_key", ignoreDuplicates: true })
    .select("id");
  if (inserted.error) fail("save a discovered brand", inserted.error);
  const isNew = (inserted.data ?? []).length > 0;
  const row = isNew ? inserted.data![0] : (await db().from("discovered_brands").select("id").eq("name_key", key).single()).data;
  if (!row) return false;
  const link = await db()
    .from("discovered_brand_mentions")
    .upsert({ discovered_brand_id: row.id, response_id: responseId }, { onConflict: "discovered_brand_id,response_id", ignoreDuplicates: true });
  if (link.error) fail("link a discovered brand", link.error);
  return isNew;
}

/** Recomputes each discovered brand's count from its answer links. */
async function recountDiscovered() {
  const { data, error } = await db().from("discovered_brand_mentions").select("discovered_brand_id");
  if (error) fail("count discovered brands", error);
  const counts = new Map<string, number>();
  for (const r of (data ?? []) as { discovered_brand_id: string }[]) counts.set(r.discovered_brand_id, (counts.get(r.discovered_brand_id) ?? 0) + 1);
  const all = await db().from("discovered_brands").select("id, count");
  if (all.error) fail("load discovered brands", all.error);
  for (const b of (all.data ?? []) as { id: string; count: number }[]) {
    const n = counts.get(b.id) ?? 0;
    if (n !== b.count) await db().from("discovered_brands").update({ count: n, updated_at: new Date().toISOString() }).eq("id", b.id);
  }
}

async function tallyRun(runId: string) {
  const { data, error } = await db().from("responses").select("analysis_status, truncated").eq("run_id", runId).eq("status", "ok");
  if (error) fail("count analyzed answers", error);
  const rows = (data ?? []) as { analysis_status: string; truncated: boolean }[];
  return {
    total: rows.length,
    done: rows.filter((r) => r.analysis_status === "done").length,
    pending: rows.filter((r) => r.analysis_status === "pending").length,
    error: rows.filter((r) => r.analysis_status === "error").length,
    truncatedAnalyzed: rows.filter((r) => r.analysis_status === "done" && r.truncated).length,
  };
}

export async function analyzeRun(runId: string, options: { deadlineMs: number; onAnswer?: (e: AnalyzeEvent) => void }): Promise<AnalysisProgress> {
  const deadline = Date.now() + options.deadlineMs;
  await acquireLease(runId, deadline);

  let classifiers: Classifier[] = [];
  let stoppedReason: string | null = null;
  let analyzedNow = 0;
  let mentionsFound = 0;
  const rejectedByReason: Partial<Record<RejectionReason, number>> = {};
  const newBrands: string[] = [];

  try {
    const [{ defs, ids }, modelsRes, pendingRes, promptsRes] = await Promise.all([
      loadBrands(),
      db().from("models").select(COLUMNS.models),
      db().from("responses").select("id, raw_text, model_id, prompt_id").eq("run_id", runId).eq("status", "ok").in("analysis_status", ["pending", "error"]).order("created_at"),
      db().from("prompts").select("id, text"),
    ]);
    if (modelsRes.error) fail("load models", modelsRes.error);
    if (pendingRes.error) fail("load answers", pendingRes.error);
    const models: Model[] = ((modelsRes.data ?? []) as unknown as ModelRow[]).map(toModel);
    const modelName = new Map(models.map((m) => [m.id, m.displayName]));
    const promptText = new Map(((promptsRes.data ?? []) as { id: string; text: string }[]).map((p) => [p.id, p.text]));
    const pending = (pendingRes.data ?? []) as PendingResponse[];
    classifiers = await loadClassifiers(models);
    const before = await tallyRun(runId);
    let done = before.done;

    for (const r of pending) {
      if (Date.now() >= deadline) {
        stoppedReason = "Time limit for this chunk reached; run it again to continue.";
        break;
      }
      const found = extractMentions(r.raw_text, defs);
      const result = await classify(classifiers, r.raw_text, found.map((m) => m.brand), deadline, runId);
      if (result.kind === "exhausted") {
        stoppedReason = "Free daily limits reached for every analysis model. Pending answers continue tomorrow.";
        break;
      }
      if (result.kind === "deferred") {
        stoppedReason = "Rate limited; run it again in a minute to continue.";
        break;
      }
      const event = { total: before.total, model: modelName.get(r.model_id) ?? "Unknown model", prompt: r.prompt_id ? (promptText.get(r.prompt_id) ?? "") : "" };
      if (result.kind === "error" || result.kind === "invalid") {
        await db().from("responses").update({ analysis_status: "error" }).eq("id", r.id);
        options.onAnswer?.({ ...event, done, brands: found.length, rejected: 0, status: "error", note: result.message });
        continue;
      }

      const verified = verifyClassification(found.map((m) => m.brand), result.classification, r.raw_text);
      for (const rej of verified.rejected) {
        rejectedByReason[rej.reason] = (rejectedByReason[rej.reason] ?? 0) + 1;
        console.warn(`[analysis] dropped ${rej.reason}: "${rej.value}" (response ${r.id})`);
      }

      // Replace this answer's analysis.
      const del = await db().from("mentions").delete().eq("response_id", r.id);
      if (del.error) fail("clear old mentions", del.error);
      await db().from("discovered_brand_mentions").delete().eq("response_id", r.id);
      if (found.length > 0) {
        const byBrand = new Map(verified.mentions.map((m) => [m.brand, m]));
        const ins = await db()
          .from("mentions")
          .insert(
            found.map((f) => {
              const v = byBrand.get(f.brand)!;
              return {
                response_id: r.id,
                brand: f.brand,
                brand_id: ids.get(f.brand) ?? null,
                position: f.position,
                sentiment: v.sentiment,
                mention_type: v.mentionType,
                evidence: f.evidence,
                char_index: f.charIndex,
                method: "rule",
                verified: v.verified,
              };
            }),
          );
        if (ins.error) fail("save mentions", ins.error);
      }
      for (const name of verified.otherBrands) {
        if (await recordDiscovered(name, r.id)) newBrands.push(name);
      }
      const upd = await db().from("responses").update({ analysis_status: "done", analyzed_at: new Date().toISOString() }).eq("id", r.id);
      if (upd.error) fail("mark the answer analyzed", upd.error);

      analyzedNow += 1;
      mentionsFound += found.length;
      done += 1;
      options.onAnswer?.({ ...event, done, brands: found.length, rejected: verified.rejected.length, status: "done" });
    }
    if (analyzedNow > 0) await recountDiscovered();
  } finally {
    await releaseLease(runId);
  }

  const after = await tallyRun(runId);
  const usage = await Promise.all(
    classifiers.map(async (c) => ({ model: c.model.displayName, provider: c.model.provider, used: await requestsToday(c.model), limit: c.model.dailyLimit, callsNow: c.calls })),
  );
  return {
    runId,
    ...after,
    analyzedNow,
    mentionsFound,
    rejectedClaims: Object.values(rejectedByReason).reduce((a, b) => a + (b ?? 0), 0),
    rejectedByReason,
    newBrands,
    calls: usage,
    stoppedReason,
  };
}

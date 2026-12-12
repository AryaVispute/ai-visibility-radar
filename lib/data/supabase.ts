/**
 * Supabase data source. Fetches raw rows (anon key, RLS read-only), maps them
 * to domain types, then builds views with the same code as mock mode.
 * Writes use the server-only service role client.
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { classifyUrl } from "../sources";
import { getPublicClient } from "../supabase/public";
import { getServerClient } from "../supabase/server";
import {
  COLUMNS,
  fromPromptInput,
  fromResponseInput,
  toDiscoveredBrand,
  toInsight,
  toMention,
  toModel,
  toReview,
  toPrompt,
  toResponse,
  toRun,
  type DiscoveredBrandRow,
  type InsightRow,
  type MentionRow,
  type ReviewRow,
  type ModelRow,
  type PromptRow,
  type ResponseRow,
  type RunRow,
} from "../supabase/mappers";
import type { DiscoveredBrand, Insight, Mention, Model, Prompt, Response, Review, Run } from "../types";
import { DuplicateManualResponseError, DuplicatePromptError, type DataSource, type ManualResponseInput, type PromptInput } from "./types";
import {
  buildBrandModelMatrix,
  buildDashboardStats,
  buildFilterOptions,
  buildGapList,
  buildInsights,
  buildReview,
  buildReviewSummary,
  buildRunDetail,
  buildSourceComparison,
  buildRuns,
  buildShareOfVoice,
  buildTrend,
  indexSnapshot,
  type IndexedSnapshot,
} from "./views";

/** Cache tag for everything read from Supabase. Writes call updateTag(DATA_TAG). */
export const DATA_TAG = "radar-data";

const PAGE_SIZE = 1000; // PostgREST's default max rows per request.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(what: string, error: { message: string; code?: string }): never {
  throw new Error(`Couldn't ${what} from Supabase: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

/** Fetches every row of a table in pages of 1,000. */
async function selectAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getPublicClient()
      .from(table)
      .select(columns)
      .order(orderBy, { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) fail(`load ${table}`, error);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < PAGE_SIZE) return rows;
  }
}

interface RawData {
  prompts: Prompt[];
  models: Model[];
  runs: Run[];
  responses: Response[];
  mentions: Mention[];
  discovered: DiscoveredBrand[];
  insights: Insight[];
  reviews: Review[];
}

/**
 * All rows, cached briefly. App writes refresh it immediately via DATA_TAG;
 * CLI runs (scripts/run.ts) show up within about a minute.
 */
async function loadRaw(): Promise<RawData> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(DATA_TAG);
  return fetchRaw();
}

/** All rows, uncached. Scripts outside Next.js (README results) use this through freshSnapshot(). */
async function fetchRaw(): Promise<RawData> {

  const [promptRows, modelRows, runRows, responseRows, mentionRows, discoveredRows, discoveredLinks, insightRows, reviewRows] = await Promise.all([
    selectAll<PromptRow>("prompts", COLUMNS.prompts, "created_at"),
    selectAll<ModelRow>("models", COLUMNS.models, "created_at"),
    selectAll<RunRow>("runs", COLUMNS.runs, "started_at"),
    selectAll<ResponseRow>("responses", COLUMNS.responses, "created_at"),
    selectAll<MentionRow>("mentions", COLUMNS.mentions, "id"),
    selectAll<DiscoveredBrandRow>("discovered_brands", COLUMNS.discovered, "name"),
    selectAll<{ discovered_brand_id: string; response_id: string }>("discovered_brand_mentions", COLUMNS.discoveredMentions, "id"),
    selectAll<InsightRow>("insights", COLUMNS.insights, "created_at"),
    selectAll<ReviewRow>("reviews", COLUMNS.reviews, "created_at"),
  ]);
  const linksByBrand = new Map<string, string[]>();
  for (const l of discoveredLinks) linksByBrand.set(l.discovered_brand_id, [...(linksByBrand.get(l.discovered_brand_id) ?? []), l.response_id]);

  return {
    prompts: promptRows.map(toPrompt),
    models: modelRows.map(toModel),
    runs: runRows.map(toRun),
    responses: responseRows.map(toResponse).filter((r): r is Response => r !== null),
    mentions: mentionRows.map(toMention).filter((m): m is Mention => m !== null),
    discovered: discoveredRows.map((row) => toDiscoveredBrand(row, linksByBrand.get(row.id) ?? [])),
    insights: insightRows.map(toInsight).filter((i): i is Insight => i !== null),
    reviews: reviewRows.map(toReview).filter((r): r is Review => r !== null),
  };
}

/** A snapshot read straight from Supabase, for scripts that run outside Next.js. */
export async function freshSnapshot(): Promise<IndexedSnapshot> {
  return indexSnapshot({ ...(await fetchRaw()), sourceMeta: classifyUrl });
}

async function snapshot(): Promise<IndexedSnapshot> {
  // Cited-source kinds are inferred from the URL; whether a page lists AeroLeads isn't tracked yet.
  return indexSnapshot({ ...(await loadRaw()), sourceMeta: classifyUrl });
}

function isDuplicate(error: { code?: string }) {
  return error.code === "23505";
}

export const supabaseSource: DataSource = {
  async getFilterOptions(filter = {}) {
    return buildFilterOptions(await snapshot(), filter);
  },
  async getModels() {
    return (await loadRaw()).models;
  },
  async getDashboardStats(filter = {}) {
    return buildDashboardStats(await snapshot(), filter);
  },
  async getShareOfVoice(filter = {}) {
    return buildShareOfVoice(await snapshot(), filter);
  },
  async getBrandModelMatrix(filter = {}) {
    return buildBrandModelMatrix(await snapshot(), filter);
  },
  async getGapList(filter = {}) {
    return buildGapList(await snapshot(), filter);
  },
  async getTrend(filter = {}) {
    return buildTrend(await snapshot(), filter);
  },
  async getRuns() {
    return buildRuns(await snapshot());
  },
  async getRunDetail(id) {
    if (!UUID.test(id)) return null;
    return buildRunDetail(await snapshot(), id);
  },
  async getPrompts() {
    return (await loadRaw()).prompts;
  },
  async getInsights(filter = {}) {
    return buildInsights(await snapshot(), filter);
  },
  async getSourceComparison(filter = {}) {
    return buildSourceComparison(await snapshot(), filter);
  },
  async getReview(runId) {
    return buildReview(await snapshot(), runId && UUID.test(runId) ? runId : undefined);
  },
  async getReviewSummary() {
    return buildReviewSummary(await snapshot());
  },

  async createPrompt(input: PromptInput) {
    const { data, error } = await getServerClient().from("prompts").insert(fromPromptInput(input)).select().single();
    if (error) {
      if (isDuplicate(error)) throw new DuplicatePromptError();
      fail("save the prompt", error);
    }
    return toPrompt(data as PromptRow);
  },
  async updatePrompt(id, input) {
    if (!UUID.test(id)) return null;
    const { data, error } = await getServerClient().from("prompts").update(fromPromptInput(input)).eq("id", id).select().maybeSingle();
    if (error) {
      if (isDuplicate(error)) throw new DuplicatePromptError();
      fail("save the prompt", error);
    }
    return data ? toPrompt(data as PromptRow) : null;
  },
  async setPromptActive(id, active) {
    if (!UUID.test(id)) return null;
    const { data, error } = await getServerClient().from("prompts").update({ active }).eq("id", id).select().maybeSingle();
    if (error) fail("update the prompt", error);
    return data ? toPrompt(data as PromptRow) : null;
  },
  async deletePrompt(id) {
    if (!UUID.test(id)) return false;
    const { data, error } = await getServerClient().from("prompts").delete().eq("id", id).select("id");
    if (error) fail("delete the prompt", error);
    return (data ?? []).length > 0;
  },

  async addManualResponse(input: ManualResponseInput) {
    if (![input.runId, input.promptId, input.modelId].every((id) => UUID.test(id))) throw new Error("Unknown run, prompt or model.");
    const db = getServerClient();
    const [model, run] = await Promise.all([
      db.from("models").select("provider").eq("id", input.modelId).maybeSingle(),
      db.from("runs").select("id").eq("id", input.runId).maybeSingle(),
    ]);
    if (model.error) fail("check the model", model.error);
    if (run.error) fail("check the run", run.error);
    if (!run.data) throw new Error("This run no longer exists.");
    if ((model.data as { provider: string } | null)?.provider !== "manual") throw new Error("Pick one of the manual models (free web apps).");
    const { error } = await db.from("responses").insert(
      fromResponseInput({ ...input, status: "ok", error: null, source: "manual", latencyMs: null, tokensIn: null, tokensOut: null, truncated: false }),
    );
    if (error) {
      if (isDuplicate(error)) throw new DuplicateManualResponseError();
      fail("save the answer", error);
    }
  },

  async saveReview(input) {
    if (!UUID.test(input.responseId)) throw new Error("Unknown answer.");
    const db = getServerClient();
    if (input.verdict === "missed") {
      const found = await db.from("mentions").select("id").eq("response_id", input.responseId).eq("brand", input.brand).maybeSingle();
      if (found.error) fail("check the mentions", found.error);
      if (found.data) throw new Error(`${input.brand} was already extracted from this answer. Mark that mention instead.`);
      const { error } = await db.from("reviews").insert({ response_id: input.responseId, mention_id: null, brand: input.brand, verdict: "missed" });
      if (error && !isDuplicate(error)) fail("save the review", error);
      return;
    }
    if (!UUID.test(input.mentionId)) throw new Error("Unknown mention.");
    const mention = await db.from("mentions").select("id, brand").eq("id", input.mentionId).eq("response_id", input.responseId).maybeSingle();
    if (mention.error) fail("check the mention", mention.error);
    if (!mention.data) throw new Error("This mention no longer exists. Reload the page.");
    // One verdict per mention: replace any earlier one.
    const del = await db.from("reviews").delete().eq("mention_id", input.mentionId);
    if (del.error) fail("replace the review", del.error);
    const { error } = await db
      .from("reviews")
      .insert({ response_id: input.responseId, mention_id: input.mentionId, brand: (mention.data as { brand: string }).brand, verdict: input.verdict });
    if (error) fail("save the review", error);
  },
  async deleteReview(id) {
    if (!UUID.test(id)) return false;
    const { data, error } = await getServerClient().from("reviews").delete().eq("id", id).select("id");
    if (error) fail("delete the review", error);
    return (data ?? []).length > 0;
  },
};

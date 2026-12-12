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
  fromPromptInput,
  toMention,
  toModel,
  toPrompt,
  toResponse,
  toRun,
  type MentionRow,
  type ModelRow,
  type PromptRow,
  type ResponseRow,
  type RunRow,
} from "../supabase/mappers";
import type { Mention, Model, Prompt, Response, Run } from "../types";
import { DuplicatePromptError, type DataSource, type PromptInput } from "./types";
import {
  buildBrandModelMatrix,
  buildDashboardStats,
  buildFilterOptions,
  buildGapList,
  buildInsights,
  buildRunDetail,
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
}

/** All rows, cached for a few minutes and refreshed immediately after prompt edits. */
async function loadRaw(): Promise<RawData> {
  "use cache";
  cacheLife("minutes");
  cacheTag(DATA_TAG);

  const [promptRows, modelRows, runRows, responseRows, mentionRows] = await Promise.all([
    selectAll<PromptRow>("prompts", "id, text, category, active, created_at", "created_at"),
    selectAll<ModelRow>("models", "id, openrouter_id, display_name, has_web_search, active, created_at", "created_at"),
    selectAll<RunRow>("runs", "id, started_at, finished_at, status, cost_estimate, error", "started_at"),
    selectAll<ResponseRow>("responses", "id, run_id, prompt_id, model_id, raw_text, cited_urls, latency_ms, created_at", "id"),
    selectAll<MentionRow>("mentions", "id, response_id, brand, position, sentiment, verified", "id"),
  ]);

  return {
    prompts: promptRows.map(toPrompt),
    models: modelRows.map(toModel),
    runs: runRows.map(toRun),
    responses: responseRows.map(toResponse).filter((r): r is Response => r !== null),
    mentions: mentionRows.map(toMention).filter((m): m is Mention => m !== null),
  };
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
};

/**
 * The one place where database rows (snake_case) become domain types (camelCase)
 * and back. Keep in sync with supabase/migrations/*.sql and lib/types.ts.
 */
import {
  BRANDS,
  PROMPT_CATEGORIES,
  RUN_STATUSES,
  SENTIMENTS,
  type Brand,
  type Mention,
  type Model,
  type Prompt,
  type PromptCategory,
  type Response,
  type Run,
  type RunStatus,
  type Sentiment,
} from "../types";

/* Row shapes, as returned by PostgREST. */

export interface PromptRow {
  id: string;
  text: string;
  category: string;
  active: boolean;
  created_at: string;
}

export interface ModelRow {
  id: string;
  openrouter_id: string;
  display_name: string;
  has_web_search: boolean;
  active: boolean;
  created_at: string;
}

export interface RunRow {
  id: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  /** numeric arrives as a string or number depending on the driver. */
  cost_estimate: string | number;
  error: string | null;
}

export interface ResponseRow {
  id: string;
  run_id: string;
  prompt_id: string | null;
  model_id: string;
  raw_text: string;
  cited_urls: unknown;
  latency_ms: number | null;
  created_at: string;
}

export interface MentionRow {
  id: string;
  response_id: string;
  brand: string;
  position: number;
  sentiment: string;
  verified: boolean;
}

/* Guards for text columns constrained by CHECK constraints. */

function isOneOf<T extends string>(list: readonly T[], value: string): value is T {
  return (list as readonly string[]).includes(value);
}

/* Row → domain. */

export function toPrompt(row: PromptRow): Prompt {
  return {
    id: row.id,
    text: row.text,
    category: isOneOf(PROMPT_CATEGORIES, row.category) ? row.category : "discovery",
    active: row.active,
    createdAt: row.created_at,
  };
}

export function toModel(row: ModelRow): Model {
  return {
    id: row.id,
    openrouterId: row.openrouter_id,
    displayName: row.display_name,
    hasWebSearch: row.has_web_search,
    active: row.active,
  };
}

export function toRun(row: RunRow): Run {
  return {
    id: row.id,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    status: isOneOf<RunStatus>(RUN_STATUSES, row.status) ? row.status : "failed",
    costEstimate: Number(row.cost_estimate) || 0,
    error: row.error,
  };
}

/** Returns null for answers whose prompt was deleted; they are left out of metrics. */
export function toResponse(row: ResponseRow): Response | null {
  if (!row.prompt_id) return null;
  const urls = Array.isArray(row.cited_urls) ? row.cited_urls.filter((u): u is string => typeof u === "string") : [];
  return {
    id: row.id,
    runId: row.run_id,
    promptId: row.prompt_id,
    modelId: row.model_id,
    rawText: row.raw_text,
    citedUrls: urls,
    latencyMs: row.latency_ms ?? 0,
  };
}

/** Returns null for brands outside the tracked set. */
export function toMention(row: MentionRow): Mention | null {
  if (!isOneOf<Brand>(BRANDS, row.brand)) return null;
  return {
    id: row.id,
    responseId: row.response_id,
    brand: row.brand,
    position: row.position,
    sentiment: isOneOf<Sentiment>(SENTIMENTS, row.sentiment) ? row.sentiment : "neutral",
    verified: row.verified,
  };
}

/* Domain → row, for writes. */

export interface PromptInput {
  text: string;
  category: PromptCategory;
  active: boolean;
}

export function fromPromptInput(input: PromptInput): Pick<PromptRow, "text" | "category" | "active"> {
  return { text: input.text, category: input.category, active: input.active };
}

export interface ModelInput {
  openrouterId: string;
  displayName: string;
  hasWebSearch: boolean;
  active: boolean;
}

export function fromModelInput(input: ModelInput): Pick<ModelRow, "openrouter_id" | "display_name" | "has_web_search" | "active"> {
  return {
    openrouter_id: input.openrouterId,
    display_name: input.displayName,
    has_web_search: input.hasWebSearch,
    active: input.active,
  };
}

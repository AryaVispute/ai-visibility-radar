/**
 * The one place where database rows (snake_case) become domain types (camelCase)
 * and back. Keep in sync with supabase/migrations/*.sql and lib/types.ts.
 */
import {
  ANALYSIS_STATUSES,
  BRANDS,
  DETECTION_METHODS,
  INSIGHT_KINDS,
  MENTION_TYPES,
  REVIEW_VERDICTS,
  PROMPT_CATEGORIES,
  PROVIDERS,
  REASONING_EFFORTS,
  RESPONSE_SOURCES,
  RESPONSE_STATUSES,
  RUN_STATUSES,
  SENTIMENTS,
  type AnalysisStatus,
  type Brand,
  type DetectionMethod,
  type DiscoveredBrand,
  type Insight,
  type InsightKind,
  type MentionType,
  type Review,
  type ReviewVerdict,
  type Mention,
  type Model,
  type Prompt,
  type PromptCategory,
  type Provider,
  type ReasoningEffort,
  type Response,
  type ResponseSource,
  type ResponseStatus,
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
  api_model_id: string;
  display_name: string;
  provider: string;
  has_web_search: boolean;
  is_free: boolean;
  daily_limit: number | null;
  max_output_tokens: number | null;
  reasoning_effort: string | null;
  max_continuations: number;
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
  total_tasks: number;
  done_tasks: number;
  is_dry_run: boolean;
  is_pilot: boolean;
  label: string | null;
  prompt_ids: string[] | null;
  model_ids: string[] | null;
  locked_until: string | null;
}

export interface ResponseRow {
  id: string;
  run_id: string;
  prompt_id: string | null;
  model_id: string;
  status: string;
  error: string | null;
  source: string;
  raw_text: string;
  cited_urls: unknown;
  latency_ms: number | null;
  tokens_in: number | null;
  tokens_out: number | null;
  truncated: boolean;
  continuations: number;
  analysis_status: string;
  analyzed_at: string | null;
  created_at: string;
}

export interface MentionRow {
  id: string;
  response_id: string;
  brand: string;
  brand_id: string | null;
  position: number;
  sentiment: string;
  mention_type: string;
  evidence: string | null;
  char_index: number | null;
  method: string;
  verified: boolean;
}

export interface DiscoveredBrandRow {
  id: string;
  name: string;
  first_seen_response_id: string | null;
  count: number;
}

export interface ReviewRow {
  id: string;
  response_id: string;
  mention_id: string | null;
  brand: string | null;
  verdict: string;
  note: string | null;
  created_at: string;
}

export interface InsightRow {
  id: string;
  run_id: string;
  kind: string;
  title: string;
  body: string;
  priority: number;
  evidence: unknown;
  source: string;
  created_at: string;
}

/** Column lists for selects, so reads and row types stay in step. */
export const COLUMNS = {
  prompts: "id, text, category, active, created_at",
  models: "id, api_model_id, display_name, provider, has_web_search, is_free, daily_limit, max_output_tokens, reasoning_effort, max_continuations, active, created_at",
  runs: "id, started_at, finished_at, status, cost_estimate, error, total_tasks, done_tasks, is_dry_run, is_pilot, label, prompt_ids, model_ids, locked_until",
  responses: "id, run_id, prompt_id, model_id, status, error, source, raw_text, cited_urls, latency_ms, tokens_in, tokens_out, truncated, continuations, analysis_status, analyzed_at, created_at",
  mentions: "id, response_id, brand, brand_id, position, sentiment, mention_type, evidence, char_index, method, verified",
  discovered: "id, name, first_seen_response_id, count",
  discoveredMentions: "discovered_brand_id, response_id",
  reviews: "id, response_id, mention_id, brand, verdict, note, created_at",
  insights: "id, run_id, kind, title, body, priority, evidence, source, created_at",
} as const;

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
    apiModelId: row.api_model_id,
    displayName: row.display_name,
    provider: isOneOf<Provider>(PROVIDERS, row.provider) ? row.provider : "manual",
    hasWebSearch: row.has_web_search,
    isFree: row.is_free,
    dailyLimit: row.daily_limit,
    maxOutputTokens: row.max_output_tokens,
    reasoningEffort: row.reasoning_effort && isOneOf<ReasoningEffort>(REASONING_EFFORTS, row.reasoning_effort) ? row.reasoning_effort : null,
    maxContinuations: row.max_continuations ?? 0,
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
    totalTasks: row.total_tasks,
    doneTasks: row.done_tasks,
    isDryRun: row.is_dry_run,
    isPilot: row.is_pilot ?? false,
    label: row.label ?? null,
    promptIds: row.prompt_ids ?? [],
    modelIds: row.model_ids ?? [],
  };
}

/** Keeps only http(s) URLs that parse, so the UI can render them safely. */
export function cleanUrls(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((u): u is string => {
    if (typeof u !== "string") return false;
    try {
      return /^https?:$/.test(new URL(u).protocol);
    } catch {
      return false;
    }
  });
}

/** Returns null for answers whose prompt was deleted; they are left out of metrics. */
export function toResponse(row: ResponseRow): Response | null {
  if (!row.prompt_id) return null;
  return {
    id: row.id,
    runId: row.run_id,
    promptId: row.prompt_id,
    modelId: row.model_id,
    status: isOneOf<ResponseStatus>(RESPONSE_STATUSES, row.status) ? row.status : "error",
    error: row.error,
    source: isOneOf<ResponseSource>(RESPONSE_SOURCES, row.source) ? row.source : "api",
    rawText: row.raw_text,
    citedUrls: cleanUrls(row.cited_urls),
    latencyMs: row.latency_ms,
    tokensIn: row.tokens_in,
    tokensOut: row.tokens_out,
    truncated: row.truncated ?? false,
    continuations: row.continuations ?? 0,
    analysisStatus: isOneOf<AnalysisStatus>(ANALYSIS_STATUSES, row.analysis_status ?? "") ? row.analysis_status as AnalysisStatus : "pending",
    analyzedAt: row.analyzed_at ?? null,
    createdAt: row.created_at,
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
    mentionType: isOneOf<MentionType>(MENTION_TYPES, row.mention_type ?? "") ? (row.mention_type as MentionType) : "mentioned",
    evidence: row.evidence ?? null,
    charIndex: row.char_index ?? null,
    method: isOneOf<DetectionMethod>(DETECTION_METHODS, row.method ?? "") ? (row.method as DetectionMethod) : "rule",
    verified: row.verified,
  };
}

export function toDiscoveredBrand(row: DiscoveredBrandRow, responseIds: string[]): DiscoveredBrand {
  return { id: row.id, name: row.name, firstSeenResponseId: row.first_seen_response_id, count: row.count, responseIds };
}

export function toReview(row: ReviewRow): Review | null {
  if (!isOneOf<ReviewVerdict>(REVIEW_VERDICTS, row.verdict)) return null;
  return {
    id: row.id,
    responseId: row.response_id,
    mentionId: row.mention_id,
    brand: row.brand && isOneOf<Brand>(BRANDS, row.brand) ? row.brand : null,
    verdict: row.verdict,
    note: row.note,
    createdAt: row.created_at,
  };
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function toInsight(row: InsightRow): Insight | null {
  if (!isOneOf<InsightKind>(INSIGHT_KINDS, row.kind)) return null;
  const ev = (row.evidence && typeof row.evidence === "object" ? row.evidence : {}) as Record<string, unknown>;
  return {
    id: row.id,
    runId: row.run_id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    priority: row.priority,
    evidence: { promptIds: stringList(ev.prompt_ids), responseIds: stringList(ev.response_ids), urls: cleanUrls(ev.urls), queries: stringList(ev.queries) },
    source: row.source === "llm" ? "llm" : "rule",
    createdAt: row.created_at,
  };
}

/** Insight evidence as stored (snake_case keys). */
export function fromInsightEvidence(e: Insight["evidence"]) {
  return { prompt_ids: e.promptIds, response_ids: e.responseIds, urls: e.urls, queries: e.queries };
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

export type ModelInput = Omit<Model, "id">;

export function fromModelInput(input: ModelInput): Omit<ModelRow, "id" | "created_at"> {
  return {
    api_model_id: input.apiModelId,
    display_name: input.displayName,
    provider: input.provider,
    has_web_search: input.hasWebSearch,
    is_free: input.isFree,
    daily_limit: input.dailyLimit,
    max_output_tokens: input.maxOutputTokens,
    reasoning_effort: input.reasoningEffort,
    max_continuations: input.maxContinuations,
    active: input.active,
  };
}

/** A task outcome or manual answer, ready to insert. */
export interface ResponseInput {
  runId: string;
  promptId: string;
  modelId: string;
  status: ResponseStatus;
  error: string | null;
  source: ResponseSource;
  rawText: string;
  citedUrls: string[];
  latencyMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  truncated: boolean;
  /** Defaults to 0. */
  continuations?: number;
}

export function fromResponseInput(input: ResponseInput): Omit<ResponseRow, "id" | "created_at" | "analysis_status" | "analyzed_at"> {
  return {
    run_id: input.runId,
    prompt_id: input.promptId,
    model_id: input.modelId,
    status: input.status,
    error: input.error,
    source: input.source,
    raw_text: input.rawText,
    cited_urls: input.citedUrls,
    latency_ms: input.latencyMs,
    tokens_in: input.tokensIn,
    tokens_out: input.tokensOut,
    truncated: input.truncated,
    continuations: input.continuations ?? 0,
  };
}

/** Domain types. Keep in sync with supabase/migrations/*.sql (mapped in lib/supabase/mappers.ts). */

export const BRANDS = [
  "AeroLeads",
  "Apollo",
  "Hunter",
  "Lusha",
  "Snov.io",
  "RocketReach",
  "Kaspr",
  "ZoomInfo",
] as const;

export type Brand = (typeof BRANDS)[number];

export const OWN_BRAND: Brand = "AeroLeads";

export type PromptCategory = "discovery" | "comparison" | "alternative" | "how-to";

export const PROMPT_CATEGORIES = [
  "discovery",
  "comparison",
  "alternative",
  "how-to",
] as const satisfies readonly PromptCategory[];

export interface Prompt {
  id: string;
  text: string;
  category: PromptCategory;
  active: boolean;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

export const PROVIDERS = ["openrouter", "google", "groq", "manual"] as const;
/** Who serves a model. "manual" answers are pasted from free web apps, never called. */
export type Provider = (typeof PROVIDERS)[number];

export const REASONING_EFFORTS = ["low", "medium", "high"] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export interface Model {
  id: string;
  /** Model id at the provider, e.g. "gemini-3.5-flash-lite" or "manual/chatgpt-web". */
  apiModelId: string;
  displayName: string;
  provider: Provider;
  hasWebSearch: boolean;
  /** The runner refuses models where this is false. */
  isFree: boolean;
  /** Max requests per day the runner sends; null for manual models. */
  dailyLimit: number | null;
  /** Output-token cap; null uses the default. */
  maxOutputTokens: number | null;
  /** Reasoning effort sent to the provider; null sends none. */
  reasoningEffort: ReasoningEffort | null;
  /** Inactive models are kept for history but skipped in new runs. */
  active: boolean;
}

export const RUN_STATUSES = ["queued", "running", "completed", "failed"] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export interface Run {
  id: string;
  /** ISO 8601 timestamp. */
  startedAt: string;
  /** ISO 8601 timestamp, null while running. */
  finishedAt: string | null;
  status: RunStatus;
  /** Estimated API cost in USD. */
  costEstimate: number;
  /** Failure reason when status is "failed". */
  error: string | null;
  /** Prompt x model pairs (API models only). */
  totalTasks: number;
  /** Tasks with a response: ok, error or skipped. */
  doneTasks: number;
  /** A 2 x 2 test run, left out of dashboard metrics. */
  isDryRun: boolean;
  promptIds: string[];
  modelIds: string[];
}

/** Field names are camelCase here and snake_case in SQL; see lib/supabase/mappers.ts. */
export const RESPONSE_STATUSES = ["ok", "error", "skipped"] as const;
export type ResponseStatus = (typeof RESPONSE_STATUSES)[number];

export const RESPONSE_SOURCES = ["api", "manual"] as const;
/** "manual": pasted from a free web app, a sample, never mixed with API data. */
export type ResponseSource = (typeof RESPONSE_SOURCES)[number];

export interface Response {
  id: string;
  runId: string;
  promptId: string;
  modelId: string;
  status: ResponseStatus;
  /** Why the task failed or was skipped; null when status is "ok". */
  error: string | null;
  source: ResponseSource;
  /** Empty for error and skipped tasks. */
  rawText: string;
  citedUrls: string[];
  /** Null for manual answers. */
  latencyMs: number | null;
  tokensIn: number | null;
  tokensOut: number | null;
  /** Stopped at the output-token cap; late-listed brands may be missing. */
  truncated: boolean;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

export const SENTIMENTS = ["positive", "neutral", "negative"] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export interface Mention {
  id: string;
  responseId: string;
  brand: Brand;
  /** 1-based rank of the brand within the answer's recommendations. */
  position: number;
  sentiment: Sentiment;
  /** True when the mention was confirmed by a second extraction pass. */
  verified: boolean;
}

/** Filters accepted by the data layer. */
export interface DataFilter {
  runId?: string;
  modelId?: string;
}

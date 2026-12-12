/** Domain types. Shared by mock data now and by the Supabase layer later. */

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

export interface Model {
  id: string;
  /** Model slug on OpenRouter, e.g. "anthropic/claude-sonnet-4.5". */
  openrouterId: string;
  displayName: string;
  hasWebSearch: boolean;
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
}

/** Field names are camelCase here and snake_case in SQL; see lib/supabase/mappers.ts. */
export interface Response {
  id: string;
  runId: string;
  promptId: string;
  modelId: string;
  rawText: string;
  citedUrls: string[];
  latencyMs: number;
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

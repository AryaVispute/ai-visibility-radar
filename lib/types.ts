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

export const PROMPT_CATEGORIES: PromptCategory[] = [
  "discovery",
  "comparison",
  "alternative",
  "how-to",
];

export interface Prompt {
  id: string;
  text: string;
  category: PromptCategory;
  active: boolean;
}

export interface Model {
  id: string;
  /** Model slug on OpenRouter, e.g. "anthropic/claude-sonnet-4.5". */
  openrouterId: string;
  displayName: string;
  hasWebSearch: boolean;
}

export type RunStatus = "queued" | "running" | "completed" | "failed";

export interface Run {
  id: string;
  /** ISO 8601 timestamp. */
  startedAt: string;
  /** ISO 8601 timestamp, null while running. */
  finishedAt: string | null;
  status: RunStatus;
  /** Estimated API cost in USD. */
  costEstimate: number;
}

export interface Response {
  id: string;
  runId: string;
  promptId: string;
  modelId: string;
  rawText: string;
  citedUrls: string[];
  latencyMs: number;
}

export type Sentiment = "positive" | "neutral" | "negative";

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

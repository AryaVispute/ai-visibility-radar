/**
 * Model lineups and provider pacing. Single source for the seed script, the
 * runner and mock data. This project never uses paid models: see CLAUDE.md.
 *
 * Free lineup checked on 2026-12-12 against the OpenRouter, Gemini and Groq
 * model lists and their free-tier limits.
 */
import type { Provider, ReasoningEffort } from "./types";

export interface ModelConfig {
  /** Stable short key; used as the model id in mock data. */
  key: string;
  provider: Provider;
  /** Model id at the provider (manual models use "manual/<key>"). */
  apiModelId: string;
  displayName: string;
  hasWebSearch: boolean;
  isFree: boolean;
  /** Requests per day the runner may send; null for manual models. */
  dailyLimit: number | null;
  /** Output-token cap; null uses DEFAULT_MAX_OUTPUT_TOKENS. */
  maxOutputTokens: number | null;
  /** Reasoning effort sent to the provider; null sends none. */
  reasoningEffort: ReasoningEffort | null;
  active: boolean;
}

/**
 * Daily limits stay under each provider's free limit:
 * - OpenRouter: 50 free requests/day per account, shared by all ":free" models
 *   (under $10 credits). 20 + 20 leaves 10 for retries and tests.
 * - Gemini 3.5 Flash Lite: AI Studio doesn't show a daily cap; 40 as agreed.
 * - Groq: 1,000 requests/day on the free plan.
 */
export const FREE_MODELS: ModelConfig[] = [
  { key: "nemotron", provider: "openrouter", apiModelId: "nvidia/nemotron-3-ultra-550b-a55b:free", displayName: "Nemotron 3 Ultra (NVIDIA)", hasWebSearch: false, isFree: true, dailyLimit: 20, maxOutputTokens: null, reasoningEffort: null, active: true },
  /**
   * Exception: Muse Ember always reasons and can't turn it off. At 1,000 tokens it
   * spent the whole budget thinking. 2,500 with low effort leaves room for an answer.
   */
  { key: "muse", provider: "openrouter", apiModelId: "meta/muse-ember-1.1:free", displayName: "Muse Ember 1.1 (Meta)", hasWebSearch: false, isFree: true, dailyLimit: 20, maxOutputTokens: 2500, reasoningEffort: "low", active: true },
  { key: "gemini", provider: "google", apiModelId: "gemini-3.5-flash-lite", displayName: "Gemini 3.5 Flash Lite", hasWebSearch: false, isFree: true, dailyLimit: 40, maxOutputTokens: null, reasoningEffort: null, active: true },
  { key: "qwen", provider: "groq", apiModelId: "qwen/qwen3.8-27b", displayName: "Qwen3.8 27B (via Groq)", hasWebSearch: false, isFree: true, dailyLimit: 200, maxOutputTokens: null, reasoningEffort: null, active: true },
];

/** Answers pasted by hand from free consumer apps. The runner never calls these. */
export const MANUAL_MODELS: ModelConfig[] = [
  { key: "chatgpt-web", provider: "manual", apiModelId: "manual/chatgpt-web", displayName: "ChatGPT (free web app)", hasWebSearch: false, isFree: true, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: true },
  { key: "claude-web", provider: "manual", apiModelId: "manual/claude-web", displayName: "Claude (free web app)", hasWebSearch: false, isFree: true, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: true },
  { key: "deepseek-web", provider: "manual", apiModelId: "manual/deepseek-web", displayName: "DeepSeek (free web app)", hasWebSearch: false, isFree: true, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: true },
];

/**
 * The original paid OpenRouter lineup. Kept only as the demo dataset's models
 * and so the seed can mark these rows inactive and not free. Never run.
 */
export const LEGACY_PAID_MODELS: ModelConfig[] = [
  { key: "claude", provider: "openrouter", apiModelId: "anthropic/claude-sonnet-5.5", displayName: "Claude Sonnet 5.5", hasWebSearch: false, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "gpt", provider: "openrouter", apiModelId: "openai/gpt-6.3-astra", displayName: "GPT-6.3 Astra", hasWebSearch: true, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "gemini", provider: "openrouter", apiModelId: "google/gemini-4-hydrogen", displayName: "Gemini 4 Hydrogen", hasWebSearch: true, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "llama", provider: "openrouter", apiModelId: "meta-llama/llama-4-maverick", displayName: "Llama 4 Maverick", hasWebSearch: false, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "deepseek", provider: "openrouter", apiModelId: "deepseek/deepseek-v4.1-flash", displayName: "DeepSeek V4.1 Flash", hasWebSearch: false, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "qwen", provider: "openrouter", apiModelId: "qwen/qwen4-max", displayName: "Qwen4 Max", hasWebSearch: false, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
  { key: "perplexity", provider: "openrouter", apiModelId: "perplexity/sonar-pro", displayName: "Perplexity Sonar Pro", hasWebSearch: true, isFree: false, dailyLimit: null, maxOutputTokens: null, reasoningEffort: null, active: false },
];

export interface ProviderPacing {
  /** Max requests per minute the runner sends to this provider. */
  rpm: number;
  /** IANA zone where the provider's daily quota resets at midnight. */
  dayResetZone: string;
}

/**
 * Per-minute pacing, under each free limit:
 * - OpenRouter free models: 20/min; we send 15.
 * - Gemini 3.5 Flash Lite: 15/min and 250K tokens/min; we send 10.
 * - Groq free: 30/min but only 8,000 tokens/min; a 1,500-token answer means
 *   about 5/min fit, so we send 4.
 */
export const PROVIDER_PACING: Record<Exclude<Provider, "manual">, ProviderPacing> = {
  openrouter: { rpm: 15, dayResetZone: "UTC" },
  google: { rpm: 10, dayResetZone: "America/Los_Angeles" },
  groq: { rpm: 4, dayResetZone: "UTC" },
};

/**
 * Output cap every question is sent with, unless a model sets maxOutputTokens.
 * Raised from 1,000 to 1,500 so fewer answers stop before listing every tool.
 */
export const DEFAULT_MAX_OUTPUT_TOKENS = 1500;
export const CALL_TIMEOUT_MS = 90_000;
export const MAX_TRIES = 3;

/** When the free lineup and its limits were last checked. Shown in the report. */
export const LINEUP_CHECKED_ON = "2026-12-12";

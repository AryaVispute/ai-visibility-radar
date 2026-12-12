/** Shared interface for every model provider. */
import type { Provider, ReasoningEffort } from "../types";

export interface AskResult {
  text: string;
  citedUrls: string[];
  tokensIn: number | null;
  tokensOut: number | null;
  latencyMs: number;
  /** The provider stopped at the output-token cap. */
  truncated: boolean;
  /** Cost the provider reports for this call; null when it doesn't report one. */
  cost: number | null;
}

/**
 * rate_limit: per-minute limit, retry after a wait.
 * daily_limit: free daily quota used up, skip until tomorrow.
 * server: 5xx or network failure, worth retrying.
 * timeout: no answer within the call timeout.
 * other: anything else (bad request, auth, refused model); not retried.
 */
export type ProviderErrorKind = "rate_limit" | "daily_limit" | "server" | "timeout" | "other";

export class ProviderError extends Error {
  constructor(
    readonly kind: ProviderErrorKind,
    message: string,
    readonly status?: number,
    /** Server-suggested wait before retrying, from Retry-After or similar. */
    readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }

  get retryable(): boolean {
    return this.kind === "rate_limit" || this.kind === "server" || this.kind === "timeout";
  }
}

/** The fields a provider needs to call a model. */
export interface AskModel {
  provider: Provider;
  apiModelId: string;
  isFree: boolean;
  maxOutputTokens: number | null;
  reasoningEffort: ReasoningEffort | null;
}

/** Per-call settings derived from the model. */
export interface AskOptions {
  maxOutputTokens: number;
  reasoningEffort: ReasoningEffort | null;
  /** Omitted for answers (provider default); 0 for analysis. */
  temperature?: number;
  /** Ask for a JSON object where the provider supports it (Gemini). */
  json?: boolean;
  /** Turn reasoning off where the provider allows it (Groq: reasoning_effort "none"). */
  noReasoning?: boolean;
  /** Turns after the question, e.g. a cut-off answer and "continue" (answer continuations). */
  priorTurns?: ChatTurn[];
}

export interface ChatTurn {
  role: "assistant" | "user";
  content: string;
}

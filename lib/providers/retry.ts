/**
 * One model call with retries: per-minute 429s, 5xx and timeouts, at most
 * MAX_TRIES tries, honoring Retry-After. Shared by the runner and the analysis.
 */
import "server-only";
import { MAX_TRIES } from "../models";
import { ask } from "./index";
import { ProviderError, type AskModel, type AskOptions, type AskResult } from "./types";

export type CallOutcome =
  | { kind: "ok"; result: AskResult; attempts: number }
  | { kind: "error"; message: string; attempts: number }
  | { kind: "daily"; message: string; attempts: number }
  /** A per-minute wait would pass the deadline: try again in the next chunk. */
  | { kind: "deferred"; attempts: number };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function askWithRetry(model: AskModel, prompt: string, deadline: number, overrides: Partial<AskOptions> = {}): Promise<CallOutcome> {
  for (let attempt = 1; ; attempt++) {
    try {
      return { kind: "ok", result: await ask(model, prompt, overrides), attempts: attempt };
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError("other", e instanceof Error ? e.message : String(e));
      if (err.kind === "daily_limit") return { kind: "daily", message: err.message, attempts: attempt };
      if (!err.retryable || attempt >= MAX_TRIES) {
        return { kind: "error", message: attempt > 1 ? `${err.message} (after ${attempt} tries)` : err.message, attempts: attempt };
      }
      const backoff = (err.kind === "rate_limit" ? 10_000 : 2_000) * 2 ** (attempt - 1);
      const wait = Math.min(60_000, err.retryAfterMs ?? backoff);
      if (Date.now() + wait > deadline) {
        if (err.kind === "rate_limit") return { kind: "deferred", attempts: attempt };
        return { kind: "error", message: `${err.message} (no time left to retry)`, attempts: attempt };
      }
      await sleep(wait);
    }
  }
}

/**
 * Groq chat completions (OpenAI-compatible) on the free plan.
 * Docs: https://console.groq.com/docs/rate-limits. x-ratelimit-*-requests
 * headers refer to the daily request limit; *-tokens to tokens per minute.
 */
import "server-only";
import { requireEnv } from "../supabase/env";
import { asNumber, asString, dig, errorMessage, kindForStatus, mergeUrls, postJson, retryAfterMs, stripThinking, urlsInText } from "./http";
import { ProviderError, type AskOptions, type AskResult } from "./types";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

/** A daily hit names the per-day limit (RPD/TPD) or leaves no daily requests. */
function isDailyLimit(body: unknown, h: Headers): boolean {
  const message = asString(dig(body, "error", "message"));
  if (/per day|\bRPD\b|\bTPD\b/i.test(message)) return true;
  return h.get("x-ratelimit-remaining-requests") === "0";
}

export async function askGroq(apiModelId: string, question: string, options: AskOptions): Promise<AskResult> {
  const res = await postJson(ENDPOINT, { Authorization: `Bearer ${requireEnv("GROQ_API_KEY")}` }, {
    model: apiModelId,
    messages: [{ role: "user", content: question }, ...(options.priorTurns ?? [])],
    max_completion_tokens: options.maxOutputTokens,
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.noReasoning ? { reasoning_effort: "none" } : options.reasoningEffort ? { reasoning_effort: options.reasoningEffort } : {}),
  });

  if (res.status >= 400) {
    const kind = res.status === 429 ? (isDailyLimit(res.body, res.headers) ? "daily_limit" : "rate_limit") : kindForStatus(res.status);
    throw new ProviderError(kind, errorMessage(res.body, res.status), res.status, retryAfterMs(res.headers));
  }

  const text = stripThinking(asString(dig(res.body, "choices", 0, "message", "content")));
  if (!text) throw new ProviderError("other", "Empty answer from the model");
  return {
    text,
    citedUrls: mergeUrls(urlsInText(text)),
    tokensIn: asNumber(dig(res.body, "usage", "prompt_tokens")),
    tokensOut: asNumber(dig(res.body, "usage", "completion_tokens")),
    latencyMs: res.latencyMs,
    truncated: asString(dig(res.body, "choices", 0, "finish_reason")) === "length",
    cost: null,
  };
}

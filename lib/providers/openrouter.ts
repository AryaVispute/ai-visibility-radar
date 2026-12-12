/**
 * OpenRouter chat completions (OpenAI-compatible), ":free" models only.
 * Docs: https://openrouter.ai/docs/api-reference/limits, /docs/app-attribution,
 * /docs/use-cases/usage-accounting (usage.cost is included automatically).
 */
import "server-only";
import { requireEnv } from "../supabase/env";
import { asNumber, asString, dig, errorMessage, kindForStatus, mergeUrls, postJson, retryAfterMs, stripThinking, urlsInText } from "./http";
import { ProviderError, type AskOptions, type AskResult } from "./types";

const BASE = "https://openrouter.ai/api/v1";
const APP_TITLE = "AI Visibility Radar";

function headers(): Record<string, string> {
  return {
    Authorization: `Bearer ${requireEnv("OPENROUTER_API_KEY")}`,
    // App attribution. The referrer defaults to localhost so no personal URL is sent.
    "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
    "X-OpenRouter-Title": APP_TITLE,
    "X-Title": APP_TITLE,
  };
}

export function isFreeOpenRouterId(id: string): boolean {
  return id.endsWith(":free");
}

/**
 * OpenRouter's 429 body doesn't say which limit was hit. A daily hit says
 * "per-day" in the message, or the X-RateLimit headers show a limit of 50/1000
 * (the daily caps) with nothing remaining.
 */
function isDailyLimit(body: unknown, h: Headers): boolean {
  const message = asString(dig(body, "error", "message")).toLowerCase();
  if (/per[- ]day|daily/.test(message)) return true;
  const limit = Number(h.get("x-ratelimit-limit"));
  return h.get("x-ratelimit-remaining") === "0" && (limit === 50 || limit === 1000);
}

export async function askOpenRouter(apiModelId: string, question: string, options: AskOptions): Promise<AskResult> {
  if (!isFreeOpenRouterId(apiModelId)) {
    throw new ProviderError("other", `Refused: ${apiModelId} is not a ":free" OpenRouter model`);
  }
  const res = await postJson(`${BASE}/chat/completions`, headers(), {
    model: apiModelId,
    messages: [{ role: "user", content: question }, ...(options.priorTurns ?? [])],
    max_tokens: options.maxOutputTokens,
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.reasoningEffort ? { reasoning: { effort: options.reasoningEffort } } : {}),
  });

  // OpenRouter can return 200 with an error object when the upstream provider fails.
  const inlineError = dig(res.body, "error");
  if (res.status >= 400 || inlineError) {
    const status = res.status >= 400 ? res.status : asNumber(dig(inlineError, "code")) ?? 502;
    const kind = status === 429 ? (isDailyLimit(res.body, res.headers) ? "daily_limit" : "rate_limit") : kindForStatus(status);
    throw new ProviderError(kind, errorMessage(res.body, status), status, retryAfterMs(res.headers));
  }

  const message = dig(res.body, "choices", 0, "message");
  const text = stripThinking(asString(dig(message, "content")));
  const annotations = dig(message, "annotations");
  const cited = Array.isArray(annotations)
    ? annotations.map((a) => asString(dig(a, "url_citation", "url"))).filter(Boolean)
    : [];
  const finish = asString(dig(res.body, "choices", 0, "finish_reason"));
  if (!text) {
    throw new ProviderError(
      "other",
      finish === "length" ? `Empty answer: the ${options.maxOutputTokens.toLocaleString("en-US")}-token limit was used up before any answer text` : "Empty answer from the model",
    );
  }
  return {
    text,
    citedUrls: mergeUrls(cited, urlsInText(text)),
    tokensIn: asNumber(dig(res.body, "usage", "prompt_tokens")),
    tokensOut: asNumber(dig(res.body, "usage", "completion_tokens")),
    latencyMs: res.latencyMs,
    truncated: finish === "length",
    cost: asNumber(dig(res.body, "usage", "cost")),
  };
}

/** Free-model requests left today for this account (UTC day), or null if unknown. */
export async function openRouterFreeRequestsLeft(): Promise<number | null> {
  try {
    const res = await fetch(`${BASE}/key`, { headers: { Authorization: `Bearer ${requireEnv("OPENROUTER_API_KEY")}` }, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    return asNumber(dig(await res.json(), "data", "free_model_daily_requests", "remaining"));
  } catch {
    return null;
  }
}

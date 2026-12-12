/**
 * Google AI Studio Gemini API (generateContent) on the free tier.
 * Docs: https://ai.google.dev/api/generate-content, /gemini-api/docs/rate-limits.
 * No Google Search grounding: answers come from the model alone.
 */
import "server-only";
import { requireEnv } from "../supabase/env";
import { asNumber, asString, dig, errorMessage, kindForStatus, mergeUrls, postJson, retryAfterMs, urlsInText } from "./http";
import { ProviderError, type AskOptions, type AskResult } from "./types";

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** 429 RESOURCE_EXHAUSTED carries QuotaFailure details; daily quota ids contain "PerDay". */
function quotaDetails(body: unknown): { daily: boolean; retryMs?: number } {
  const details = dig(body, "error", "details");
  const list = Array.isArray(details) ? details : [];
  const json = JSON.stringify(list);
  const delay = list.map((d) => asString(dig(d, "retryDelay"))).find(Boolean);
  const seconds = delay ? Number.parseFloat(delay) : NaN;
  return { daily: /PerDay/i.test(json), retryMs: Number.isFinite(seconds) ? seconds * 1000 : undefined };
}

export async function askGemini(apiModelId: string, question: string, options: AskOptions): Promise<AskResult> {
  const res = await postJson(
    `${BASE}/${encodeURIComponent(apiModelId)}:generateContent`,
    { "x-goog-api-key": requireEnv("GEMINI_API_KEY") },
    {
      contents: [
        { role: "user", parts: [{ text: question }] },
        ...(options.priorTurns ?? []).map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] })),
      ],
      generationConfig: {
        maxOutputTokens: options.maxOutputTokens,
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.json ? { responseMimeType: "application/json" } : {}),
        ...(options.reasoningEffort ? { thinkingConfig: { thinkingLevel: options.reasoningEffort } } : {}),
      },
    },
  );

  if (res.status >= 400) {
    const quota = quotaDetails(res.body);
    const kind = res.status === 429 ? (quota.daily ? "daily_limit" : "rate_limit") : kindForStatus(res.status);
    throw new ProviderError(kind, errorMessage(res.body, res.status), res.status, retryAfterMs(res.headers) ?? quota.retryMs);
  }

  const candidate = dig(res.body, "candidates", 0);
  const parts = dig(candidate, "content", "parts");
  // Thought summaries are flagged with thought: true; keep only the answer.
  const text = (Array.isArray(parts) ? parts : [])
    .filter((p) => dig(p, "thought") !== true)
    .map((p) => asString(dig(p, "text")))
    .join("")
    .trim();
  if (!text) {
    const reason = asString(dig(candidate, "finishReason")) || asString(dig(res.body, "promptFeedback", "blockReason"));
    throw new ProviderError("other", `Empty answer from the model${reason ? ` (${reason})` : ""}`);
  }
  const sources = dig(candidate, "citationMetadata", "citationSources");
  const cited = Array.isArray(sources) ? sources.map((s) => asString(dig(s, "uri"))).filter(Boolean) : [];
  const usage = dig(res.body, "usageMetadata");
  const output = asNumber(dig(usage, "candidatesTokenCount"));
  const thoughts = asNumber(dig(usage, "thoughtsTokenCount"));
  return {
    text,
    citedUrls: mergeUrls(cited, urlsInText(text)),
    tokensIn: asNumber(dig(usage, "promptTokenCount")),
    tokensOut: output === null && thoughts === null ? null : (output ?? 0) + (thoughts ?? 0),
    latencyMs: res.latencyMs,
    truncated: asString(dig(candidate, "finishReason")) === "MAX_TOKENS",
    cost: null,
  };
}

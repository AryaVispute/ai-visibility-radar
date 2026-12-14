/**
 * Classifies how an answer presents each brand the rule step found, and lists
 * other tools it recommends. One free-model call per answer (plus one retry if
 * the JSON is invalid), temperature 0. Groq (Qwen) first, Gemini Flash Lite as
 * fallback; each stops at its daily limit. Every call is logged in model_calls.
 */
import "server-only";
import { refusalReason } from "../providers";
import { askWithRetry } from "../providers/retry";
import { logModelCall, requestsToday } from "../usage";
import type { Brand, Model, Provider } from "../types";
import { parseClassification, type LlmClassification } from "./schema";

/** Order in which free models are tried for classification. */
export const ANALYSIS_PROVIDER_ORDER: Provider[] = ["groq", "google"];
/**
 * Insight ideas prefer Gemini: at 10/min the 10 calls finish in about a minute,
 * against 5 minutes at Groq's 2/min. Groq is the fallback.
 */
export const INSIGHT_PROVIDER_ORDER: Provider[] = ["google", "groq"];
/**
 * Analysis pacing (requests/minute). Groq's free plan allows 1,000 output and
 * 8,000 total tokens a minute: a classification sends the whole answer
 * (~1,500 tokens) and replies in under 500, so 2 a minute fits.
 */
const ANALYSIS_RPM: Partial<Record<Provider, number>> = { groq: 2, google: 10, openrouter: 15 };
/**
 * Output cap for a classification reply. Groq runs with reasoning off and has a
 * 1,000 output tokens/minute limit; Gemini thinks (low) inside its cap.
 */
const CLASSIFY_MAX_TOKENS: Partial<Record<Provider, number>> = { groq: 450, google: 1500, openrouter: 1500 };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function classificationPrompt(answer: string, brands: Brand[]): string {
  return [
    "You are labeling an AI assistant's answer for a market-research study about B2B contact-data tools (email finders, phone finders, prospecting databases).",
    "Reply with ONLY a JSON object, no other text.",
    "",
    `Brands found in the answer: ${brands.length ? JSON.stringify(brands) : "none"}`,
    "",
    "For each brand found, give:",
    '- "type": "recommended" if the answer suggests it as a tool the reader should use or consider (listed as an option, "best for", "try"); "mentioned" if it is only named (a comparison point, background, ownership); "warned_against" if the answer advises avoiding it.',
    '- "sentiment": "positive", "neutral" or "negative", the answer\'s tone about that brand.',
    "Only classify brands from the list above.",
    "",
    '"other_brands": names of other contact-data, email-finding, phone-finding, enrichment or sales-prospecting tools the answer recommends that are not in the list. Copy the exact spelling from the answer. Product or company names only, no generic terms.',
    "",
    'Shape: {"brands":[{"name":"Apollo","type":"recommended","sentiment":"positive"}],"other_brands":["SalesQL"]}',
    "",
    "Answer to label:",
    "<<<",
    answer,
    ">>>",
  ].join("\n");
}

const RETRY_SUFFIX = "\n\nYour previous reply was not valid JSON in the required shape. Reply with only the JSON object.";

export interface Classifier {
  model: Model;
  /** Requests left today under the model's daily limit. */
  remaining: number;
  /** Set when the provider reported its daily limit. */
  blocked: string | null;
  lastCall: number;
  calls: number;
}

/** Free analysis models in fallback order, with today's remaining budget. */
export async function loadClassifiers(models: Model[], order: Provider[] = ANALYSIS_PROVIDER_ORDER): Promise<Classifier[]> {
  const usable = order.flatMap((p) => models.filter((m) => m.provider === p && m.active && refusalReason(m) === null));
  return Promise.all(
    usable.map(async (model) => ({
      model,
      remaining: model.dailyLimit === null ? Number.POSITIVE_INFINITY : model.dailyLimit - (await requestsToday(model)),
      blocked: null,
      lastCall: 0,
      calls: 0,
    })),
  );
}

export function nextClassifier(classifiers: Classifier[]): Classifier | null {
  return classifiers.find((c) => !c.blocked && c.remaining > 0) ?? null;
}

export type CallResult =
  | { kind: "ok"; text: string }
  | { kind: "error"; message: string }
  | { kind: "daily" }
  | { kind: "deferred" }
  | { kind: "no_budget" };

/** One paced, logged request to a classifier. Shared by classification and insights. */
export async function callModel(
  c: Classifier,
  prompt: string,
  deadline: number,
  meta: { runId: string | null; purpose: "classify" | "insight"; maxOutputTokens: number },
): Promise<CallResult> {
  if (c.remaining <= 0) return { kind: "no_budget" };
  const gap = Math.ceil(60_000 / (ANALYSIS_RPM[c.model.provider] ?? 10));
  const wait = c.lastCall + gap - Date.now();
  if (wait > 0) {
    if (Date.now() + wait > deadline) return { kind: "deferred" };
    await sleep(wait);
  }
  c.lastCall = Date.now();
  const outcome = await askWithRetry(c.model, prompt, deadline, {
    temperature: 0,
    maxOutputTokens: meta.maxOutputTokens,
    reasoningEffort: c.model.provider === "groq" ? null : "low",
    noReasoning: c.model.provider === "groq",
    json: c.model.provider === "google",
  });
  // Every attempt is a request against the free limit.
  c.remaining -= outcome.attempts;
  c.calls += outcome.attempts;
  const ok = outcome.kind === "ok";
  for (let i = 0; i < outcome.attempts; i++) {
    const last = i === outcome.attempts - 1;
    await logModelCall({
      modelId: c.model.id,
      runId: meta.runId,
      purpose: meta.purpose,
      status: ok && last ? "ok" : "error",
      tokensIn: ok && last ? outcome.result.tokensIn : null,
      tokensOut: ok && last ? outcome.result.tokensOut : null,
    });
  }
  if (outcome.kind === "ok") return { kind: "ok", text: outcome.result.text };
  if (outcome.kind === "daily") {
    c.blocked = outcome.message;
    return { kind: "daily" };
  }
  if (outcome.kind === "deferred") return { kind: "deferred" };
  return { kind: "error", message: outcome.message };
}

export type ClassifyResult =
  | { kind: "ok"; classification: LlmClassification; model: Model }
  | { kind: "invalid"; message: string; model: Model }
  | { kind: "error"; message: string }
  | { kind: "deferred" }
  /** Every analysis model is at its daily limit: leave the answer pending. */
  | { kind: "exhausted" };

export async function classify(classifiers: Classifier[], answer: string, brands: Brand[], deadline: number, runId: string): Promise<ClassifyResult> {
  const prompt = classificationPrompt(answer, brands);
  for (;;) {
    const c = nextClassifier(classifiers);
    if (!c) return { kind: "exhausted" };
    let lastInvalid = "";
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await callModel(c, attempt === 0 ? prompt : prompt + RETRY_SUFFIX, deadline, {
        runId,
        purpose: "classify",
        maxOutputTokens: CLASSIFY_MAX_TOKENS[c.model.provider] ?? 800,
      });
      if (res.kind === "daily" || res.kind === "no_budget") break; // try the next model
      if (res.kind === "deferred") return { kind: "deferred" };
      if (res.kind === "error") return { kind: "error", message: res.message };
      try {
        return { kind: "ok", classification: parseClassification(res.text), model: c.model };
      } catch (err) {
        lastInvalid = err instanceof Error ? err.message.slice(0, 200) : "invalid JSON";
      }
    }
    if (lastInvalid) return { kind: "invalid", message: lastInvalid, model: c.model };
  }
}

/**
 * ask(model, question): one interface over every provider. The question is
 * sent exactly as written: one user message, no system prompt, default
 * temperature, at most DEFAULT_MAX_OUTPUT_TOKENS output tokens (per-model
 * exceptions in lib/models.ts).
 */
import "server-only";
import { askGemini } from "./gemini";
import { askGroq } from "./groq";
import { askOpenRouter, isFreeOpenRouterId } from "./openrouter";
import { DEFAULT_MAX_OUTPUT_TOKENS } from "../models";
import { ProviderError, type AskModel, type AskOptions, type AskResult } from "./types";

export { ProviderError, type AskModel, type AskResult, type ProviderErrorKind } from "./types";

/** Free-only guard: why a model may not be called, or null if it may. */
export function refusalReason(model: AskModel): string | null {
  if (model.provider === "manual") return "Manual models are never called; paste their answers instead";
  if (!model.isFree) return "Refused: model is not marked free. This project never uses paid models";
  if (model.provider === "openrouter" && !isFreeOpenRouterId(model.apiModelId)) return `Refused: ${model.apiModelId} is not a ":free" OpenRouter model`;
  return null;
}

/** overrides: analysis calls set temperature 0, JSON output and their own token cap. */
export async function ask(model: AskModel, question: string, overrides: Partial<AskOptions> = {}): Promise<AskResult> {
  const refusal = refusalReason(model);
  if (refusal) throw new ProviderError("other", refusal);
  const options: AskOptions = { maxOutputTokens: model.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS, reasoningEffort: model.reasoningEffort, ...overrides };
  switch (model.provider) {
    case "openrouter":
      return askOpenRouter(model.apiModelId, question, options);
    case "google":
      return askGemini(model.apiModelId, question, options);
    case "groq":
      return askGroq(model.apiModelId, question, options);
    default:
      throw new ProviderError("other", `Unknown provider ${model.provider}`);
  }
}

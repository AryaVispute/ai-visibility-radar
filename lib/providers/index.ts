/**
 * ask(model, question): one interface over every provider. The question is
 * sent exactly as written: one user message, no system prompt, default
 * temperature, at most MAX_OUTPUT_TOKENS output tokens.
 */
import "server-only";
import { askGemini } from "./gemini";
import { askGroq } from "./groq";
import { askOpenRouter, isFreeOpenRouterId } from "./openrouter";
import { ProviderError, type AskModel, type AskResult } from "./types";

export { ProviderError, type AskModel, type AskResult, type ProviderErrorKind } from "./types";

/** Free-only guard: why a model may not be called, or null if it may. */
export function refusalReason(model: AskModel): string | null {
  if (model.provider === "manual") return "Manual models are never called; paste their answers instead";
  if (!model.isFree) return "Refused: model is not marked free. This project never uses paid models";
  if (model.provider === "openrouter" && !isFreeOpenRouterId(model.apiModelId)) return `Refused: ${model.apiModelId} is not a ":free" OpenRouter model`;
  return null;
}

export async function ask(model: AskModel, question: string): Promise<AskResult> {
  const refusal = refusalReason(model);
  if (refusal) throw new ProviderError("other", refusal);
  switch (model.provider) {
    case "openrouter":
      return askOpenRouter(model.apiModelId, question);
    case "google":
      return askGemini(model.apiModelId, question);
    case "groq":
      return askGroq(model.apiModelId, question);
    default:
      throw new ProviderError("other", `Unknown provider ${model.provider}`);
  }
}

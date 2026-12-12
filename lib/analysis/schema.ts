/** The JSON the classifier must return, validated with Zod. */
import { z } from "zod";
import { MENTION_TYPES, SENTIMENTS } from "../types";

export const llmClassificationSchema = z.object({
  brands: z
    .array(
      z.object({
        name: z.string().min(1).max(80),
        type: z.enum(MENTION_TYPES),
        sentiment: z.enum(SENTIMENTS),
      }),
    )
    .max(40),
  other_brands: z.array(z.string().max(120)).max(40).default([]),
});

export type LlmClassification = z.infer<typeof llmClassificationSchema>;

/** Pulls the first JSON object out of a reply (models sometimes wrap it in ``` fences or prose). */
export function parseJsonObject(reply: string): unknown {
  const cleaned = reply.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in the reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}

export function parseClassification(reply: string): LlmClassification {
  return llmClassificationSchema.parse(parseJsonObject(reply));
}

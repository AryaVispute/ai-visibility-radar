/**
 * Verification of the free model's classification. The model may only classify
 * brands the rule step found: anything else is dropped and counted. Every
 * "other brand" must appear literally in the answer, or it is dropped.
 * Pure: no I/O, unit-tested directly.
 */
import { resolveBrand } from "../brands";
import type { Brand, MentionType, Sentiment } from "../types";
import type { LlmClassification } from "./schema";

export interface VerifiedMention {
  brand: Brand;
  mentionType: MentionType;
  sentiment: Sentiment;
  /** False when the model didn't classify this brand and the default was kept. */
  verified: boolean;
}

export type RejectionReason = "invented_brand" | "duplicate" | "other_not_in_text" | "other_is_tracked" | "other_invalid";

export interface Rejection {
  reason: RejectionReason;
  value: string;
}

export interface VerificationResult {
  mentions: VerifiedMention[];
  otherBrands: string[];
  rejected: Rejection[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** True when `name` appears in `text` as a whole word, ignoring case. */
export function appearsLiterally(text: string, name: string): boolean {
  const n = name.trim();
  if (!n) return false;
  return new RegExp(`(?<![\\p{L}\\p{N}_])${escape(n)}(?![\\p{L}\\p{N}_])`, "iu").test(text);
}

export function verifyClassification(ruleBrands: Brand[], llm: LlmClassification | null, text: string): VerificationResult {
  const rejected: Rejection[] = [];
  const classified = new Map<Brand, { mentionType: MentionType; sentiment: Sentiment }>();
  const allowed = new Set(ruleBrands);

  for (const item of llm?.brands ?? []) {
    const brand = resolveBrand(item.name);
    if (!brand || !allowed.has(brand)) {
      rejected.push({ reason: "invented_brand", value: item.name });
      continue;
    }
    if (classified.has(brand)) {
      rejected.push({ reason: "duplicate", value: item.name });
      continue;
    }
    classified.set(brand, { mentionType: item.type, sentiment: item.sentiment });
  }

  const mentions = ruleBrands.map((brand) => {
    const c = classified.get(brand);
    return c ? { brand, ...c, verified: true } : { brand, mentionType: "mentioned" as const, sentiment: "neutral" as const, verified: false };
  });

  const otherBrands: string[] = [];
  const seen = new Set<string>();
  for (const raw of llm?.other_brands ?? []) {
    const name = raw.trim().replace(/^["'*]+|["'*.,]+$/g, "");
    if (name.length < 2 || name.length > 60 || /https?:|\n/.test(name)) {
      rejected.push({ reason: "other_invalid", value: raw });
      continue;
    }
    if (resolveBrand(name)) {
      rejected.push({ reason: "other_is_tracked", value: raw });
      continue;
    }
    if (!appearsLiterally(text, name)) {
      rejected.push({ reason: "other_not_in_text", value: raw });
      continue;
    }
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    otherBrands.push(name);
  }

  return { mentions, otherBrands, rejected };
}

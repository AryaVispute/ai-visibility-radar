/**
 * Hand-check sample and accuracy figures for /dashboard/review. Pure.
 * - Precision: of the extracted mentions reviewed, how many were real mentions
 *   (correct + wrong_type) / (correct + wrong_type + wrong).
 * - Recall: of the real mentions, how many were extracted
 *   (correct + wrong_type) / (correct + wrong_type + missed).
 * - Classification accuracy: of the real mentions, how many had the right type
 *   correct / (correct + wrong_type).
 */
import type { Mention, Response, Review } from "./types";

export const REVIEW_SAMPLE_SIZE = 15;

/** FNV-1a: a stable 32-bit hash, so the same run always gets the same sample. */
function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** A fixed pseudo-random sample of a run's analyzed answers. */
export function reviewSample<T extends Pick<Response, "id" | "runId">>(runId: string, responses: T[], size = REVIEW_SAMPLE_SIZE): T[] {
  return responses
    .filter((r) => r.runId === runId)
    .map((r) => ({ r, key: fnv1a(`${runId}:${r.id}`) }))
    .sort((a, b) => a.key - b.key || a.r.id.localeCompare(b.r.id))
    .slice(0, size)
    .map(({ r }) => r);
}

export interface Ratio {
  value: number | null;
  /** Numerator and denominator, shown next to the percentage. */
  hits: number;
  n: number;
}

export interface ReviewStats {
  answers: number;
  /** Answers with at least one verdict, or marked complete by having verdicts on all mentions. */
  reviewedAnswers: number;
  mentionsInSample: number;
  reviewedMentions: number;
  correct: number;
  wrongType: number;
  wrong: number;
  missed: number;
  precision: Ratio;
  recall: Ratio;
  classification: Ratio;
}

const ratio = (hits: number, n: number): Ratio => ({ value: n ? hits / n : null, hits, n });

export function reviewStats(sample: Pick<Response, "id">[], mentions: Mention[], reviews: Review[]): ReviewStats {
  const ids = new Set(sample.map((r) => r.id));
  const sampleMentions = mentions.filter((m) => ids.has(m.responseId));
  const mentionIds = new Set(sampleMentions.map((m) => m.id));
  const relevant = reviews.filter((r) => ids.has(r.responseId) && (r.verdict === "missed" || (r.mentionId && mentionIds.has(r.mentionId))));
  const count = (v: Review["verdict"]) => relevant.filter((r) => r.verdict === v).length;
  const correct = count("correct");
  const wrongType = count("wrong_type");
  const wrong = count("wrong");
  const missed = count("missed");
  const real = correct + wrongType;
  return {
    answers: sample.length,
    reviewedAnswers: new Set(relevant.map((r) => r.responseId)).size,
    mentionsInSample: sampleMentions.length,
    reviewedMentions: correct + wrongType + wrong,
    correct,
    wrongType,
    wrong,
    missed,
    precision: ratio(real, real + wrong),
    recall: ratio(real, real + missed),
    classification: ratio(correct, real),
  };
}

/**
 * Short, real excerpts from the radar's latest run: one line in which a model
 * recommends a competitor. Pure, so the picking rules are tested.
 * The text is the analysed evidence sentence, with markdown removed; it is never reworded.
 */
import type { RunDetail } from "../data/types";
import { OWN_BRAND } from "../types";

export interface AnswerExcerpt {
  model: string;
  brand: string;
  text: string;
  /** Where the recommended brand sits in `text`, to underline it. */
  start: number;
  end: number;
}

export const EXCERPT_MIN_WORDS = 6;
export const EXCERPT_MAX_WORDS = 20;
export const MAX_EXCERPTS = 10;

/** Strips markdown and table pipes so a line reads as plain text. */
export function cleanEvidence(raw: string): string {
  let pipe = 0;
  return raw
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/, "")
    .replace(/^\s*\||\|\s*$/g, "")
    .replace(/\s*\|\s*/g, () => (pipe++ === 0 ? ": " : "; "))
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Up to MAX_EXCERPTS lines, taking turns between models so no single model dominates. */
export function pickExcerpts(detail: RunDetail | null, max = MAX_EXCERPTS): AnswerExcerpt[] {
  if (!detail) return [];
  const names = new Map(detail.models.map((m) => [m.id, m.displayName]));
  const byModel = new Map<string, AnswerExcerpt[]>();
  const seen = new Set<string>();
  for (const r of detail.responses) {
    for (const m of [...r.mentions].sort((a, b) => a.position - b.position)) {
      if (m.mentionType !== "recommended" || m.brand === OWN_BRAND || !m.evidence) continue;
      const text = cleanEvidence(m.evidence);
      const n = words(text);
      if (n < EXCERPT_MIN_WORDS || n > EXCERPT_MAX_WORDS) continue;
      const start = text.toLowerCase().indexOf(m.brand.toLowerCase());
      const key = text.toLowerCase();
      if (start < 0 || seen.has(key)) continue;
      seen.add(key);
      const model = names.get(r.modelId) ?? "AI model";
      byModel.set(model, [...(byModel.get(model) ?? []), { model, brand: m.brand, text, start, end: start + m.brand.length }]);
    }
  }
  // Within a model, prefer different brands first.
  const queues = [...byModel.keys()].sort().map((model) => {
    const list = byModel.get(model)!;
    const firsts = list.filter((e, i) => list.findIndex((x) => x.brand === e.brand) === i);
    return [...firsts, ...list.filter((e) => !firsts.includes(e))];
  });
  const out: AnswerExcerpt[] = [];
  for (let i = 0; out.length < max && queues.some((q) => q.length > i); i++) {
    for (const q of queues) if (q[i] && out.length < max) out.push(q[i]);
  }
  return out;
}

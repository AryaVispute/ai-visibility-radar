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
    .replace(/<br\s*\/?>/gi, " ")
    // A marker between two letters stood for a break or emphasis: keep the words apart.
    .replace(/([A-Za-z0-9])(?:\*\*|__|`)+(?=[A-Za-z0-9])/g, "$1 ")
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*(?:[-•]|\d+[.)])\s+/, "")
    .replace(/^\s*\||\|\s*$/g, "")
    .replace(/\s*\|\s*/g, () => (pipe++ === 0 ? ": " : "; "))
    .replace(/\s+/g, " ")
    .replace(/\s+([.,;:!?])/g, "$1")
    .trim();
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const OWN = new RegExp(`\\b${OWN_BRAND}\\b`, "i");

/** Starts at a word boundary: a capital, a digit or an opening quote/bracket, never a lowercase fragment like "f you want". */
export const startsCleanly = (text: string) => /^["“'(]?[A-Z0-9]/.test(text);

/** Drops trailing separators; returns null if the line stops mid-thought (a dangling word like "and"). */
export function endCleanly(text: string): string | null {
  const t = text.replace(/[\s:;,–—-]+$/, "");
  if (!t || /\b(and|or|the|a|an|of|to|for|with|vs\.?)$/i.test(t) || t.endsWith("…")) return null;
  return t;
}

/** Lines about a weakness ("Downside: … as robust as ZoomInfo's") compare, they don't recommend. */
const NEGATIVE_LEAD = /^(downsides?|limitations?|cons|drawbacks?|weakness(?:es)?|caveats?|however|but|watch out)\b/i;

/** The line is about the brand: it leads with it (in the first 40%) or names it as the answer at the end. */
export function aboutBrand(text: string, start: number, end: number): boolean {
  if (NEGATIVE_LEAD.test(text)) return false;
  return start <= text.length * 0.4 || text.slice(end).replace(/[\w.]*[.!?)"”]*$/, "").trim() === "";
}

/** The answer line the mention sits on, as written (before cleaning). */
function lineAt(raw: string, index: number | null): string {
  if (index === null || index < 0 || index > raw.length) return "";
  const start = raw.lastIndexOf("\n", index - 1) + 1;
  const end = raw.indexOf("\n", index);
  return raw.slice(start, end === -1 ? raw.length : end);
}

/**
 * A heading, not a recommendation: a markdown heading or a line that is all bold, or a bare
 * title line (no sentence end, no "Brand: why" explanation) such as "RocketReach vs Lusha".
 */
export function isHeading(rawLine: string, text: string): boolean {
  if (/^\s*#{1,6}\s/.test(rawLine) || /^\s*(?:[-*•]\s+)?\*\*[^*]+\*\*:?\s*$/.test(rawLine)) return true;
  if (/\bvs\.?\s/i.test(text) && !/[.!?]$/.test(text)) return true;
  return !/[.!?)"”]$/.test(text) && !/^[^:]{1,40}:\s+\S/.test(text) && !/\s[-–—]\s/.test(text) && !/\(.+\)/.test(text);
}

/** Up to MAX_EXCERPTS lines, taking turns between models so no single model dominates. */
export function pickExcerpts(detail: RunDetail | null, max = MAX_EXCERPTS): AnswerExcerpt[] {
  if (!detail) return [];
  const names = new Map(detail.models.map((m) => [m.id, m.displayName]));
  const promptNamesUs = new Set(detail.prompts.filter((p) => OWN.test(p.text)).map((p) => p.id));
  const byModel = new Map<string, AnswerExcerpt[]>();
  const seen = new Set<string>();
  for (const r of detail.responses) {
    // A question that names AeroLeads gets answers about AeroLeads: not what buyers see by default.
    if (promptNamesUs.has(r.promptId)) continue;
    for (const m of [...r.mentions].sort((a, b) => a.position - b.position)) {
      if (m.mentionType !== "recommended" || m.brand === OWN_BRAND || !m.evidence) continue;
      const cleaned = endCleanly(cleanEvidence(m.evidence));
      if (!cleaned || !startsCleanly(cleaned) || OWN.test(cleaned) || isHeading(lineAt(r.rawText ?? "", m.charIndex), cleaned)) continue;
      const text = cleaned;
      const n = words(text);
      if (n < EXCERPT_MIN_WORDS || n > EXCERPT_MAX_WORDS) continue;
      const start = text.toLowerCase().indexOf(m.brand.toLowerCase());
      const key = text.toLowerCase();
      if (start < 0 || seen.has(key) || !aboutBrand(text, start, start + m.brand.length)) continue;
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

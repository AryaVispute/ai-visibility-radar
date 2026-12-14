/** US buyer searches for the Mention Gap Finder. Pure. */
import type { Keyword } from "./types";

export const FIXED_KEYWORDS = [
  "best email finder tools",
  "best B2B contact database",
  "Apollo alternatives",
  "Lusha alternatives",
  "ZoomInfo alternatives",
  "Hunter.io alternatives",
  "RocketReach alternatives",
  "best phone number finder for sales",
  "email finder for recruiters",
  "best sales prospecting tools",
  "best lead generation tools for B2B",
  "Apollo vs ZoomInfo vs Lusha",
];

/** Hard cap on searches per run (Serper's 2,500 free searches are one-time). */
export const MAX_QUERIES = 20;
export const MAX_GAP_KEYWORDS = 6;

/** Fixed keywords, then the radar's gap questions (most competitor-heavy first), de-duplicated and capped. */
export function buildKeywords(gapQuestions: string[]): Keyword[] {
  const out: Keyword[] = [];
  const seen = new Set<string>();
  const add = (text: string, source: Keyword["source"]) => {
    const key = text.trim().toLowerCase().replace(/\s+/g, " ");
    if (!key || seen.has(key) || out.length >= MAX_QUERIES) return;
    seen.add(key);
    out.push({ text: text.trim().replace(/\s+/g, " "), source });
  };
  FIXED_KEYWORDS.forEach((k) => add(k, "fixed"));
  gapQuestions.slice(0, MAX_GAP_KEYWORDS).forEach((q) => add(q, "gap"));
  return out;
}

/**
 * Rule-based brand detection (no AI). Finds every alias of every tracked brand
 * at word boundaries, case-insensitively. A brand word inside a link to the
 * brand's own domain (e.g. https://apollo.io/pricing) is not a mention; inside
 * other links (e.g. g2.com/compare/apollo-vs-lusha) it is.
 * Pure: no I/O, so it is unit-tested directly.
 */
import type { BrandDef } from "../brands";
import type { Brand } from "../types";

export interface RuleMention {
  brand: Brand;
  /** 1-based order of first occurrence among tracked brands. */
  position: number;
  /** Offset of the first occurrence. */
  charIndex: number;
  /** Sentence containing the first occurrence. */
  evidence: string;
  /** All counted occurrences. */
  occurrences: number;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const URL_PATTERN = /\bhttps?:\/\/[^\s<>()[\]"'`]+|\bwww\.[^\s<>()[\]"'`]+/gi;
const MAX_EVIDENCE = 300;

interface UrlSpan {
  start: number;
  end: number;
  host: string;
}

function urlSpans(text: string): UrlSpan[] {
  const spans: UrlSpan[] = [];
  for (const m of text.matchAll(URL_PATTERN)) {
    const raw = m[0];
    let host = "";
    try {
      host = new URL(raw.startsWith("www.") ? `https://${raw}` : raw).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      continue;
    }
    spans.push({ start: m.index ?? 0, end: (m.index ?? 0) + raw.length, host });
  }
  return spans;
}

function isOwnDomain(host: string, domains: string[]): boolean {
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Alias pattern: longest alias first, with boundaries that also work around dots and spaces. */
function aliasPattern(def: BrandDef): RegExp {
  const aliases = [...new Set([def.name, ...def.aliases])].sort((a, b) => b.length - a.length).map(escape);
  return new RegExp(`(?<![\\p{L}\\p{N}_])(?:${aliases.join("|")})(?![\\p{L}\\p{N}_]|\\.[\\p{L}\\p{N}])`, "giu");
}

const PATTERNS = new WeakMap<BrandDef, RegExp>();
function patternFor(def: BrandDef): RegExp {
  let p = PATTERNS.get(def);
  if (!p) {
    p = aliasPattern(def);
    PATTERNS.set(def, p);
  }
  p.lastIndex = 0;
  return p;
}

/** The sentence (or list item / table row) around an offset, without Markdown markers. */
export function sentenceAt(text: string, index: number): string {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  const lineEndRaw = text.indexOf("\n", index);
  const lineEnd = lineEndRaw === -1 ? text.length : lineEndRaw;
  const line = text.slice(lineStart, lineEnd);
  const offset = index - lineStart;
  // Sentence ends: . ! ? followed by whitespace (so "Apollo.io" and "e.g." mid-word stay intact).
  let start = 0;
  for (const m of line.slice(0, offset).matchAll(/[.!?](?=\s)/g)) start = (m.index ?? 0) + 1;
  const rest = line.slice(offset).match(/[.!?](?=\s|$)/);
  const end = rest ? offset + (rest.index ?? 0) + 1 : line.length;
  const sentence = line
    .slice(start, end)
    .replace(/^[\s>#*|•-]+|\d+[.)]\s+/, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s*\|\s*/g, " | ")
    .replace(/\s+/g, " ")
    .trim();
  return sentence.length > MAX_EVIDENCE ? `${sentence.slice(0, MAX_EVIDENCE - 1)}…` : sentence;
}

export function extractMentions(text: string, brands: BrandDef[]): RuleMention[] {
  const spans = urlSpans(text);
  const found: Omit<RuleMention, "position">[] = [];
  for (const def of brands) {
    let first = -1;
    let occurrences = 0;
    for (const m of text.matchAll(patternFor(def))) {
      const at = m.index ?? 0;
      const inUrl = spans.find((s) => at >= s.start && at < s.end);
      if (inUrl && isOwnDomain(inUrl.host, def.domains)) continue;
      occurrences += 1;
      if (first === -1) first = at;
    }
    if (first >= 0) found.push({ brand: def.name, charIndex: first, evidence: sentenceAt(text, first), occurrences });
  }
  return found.sort((a, b) => a.charIndex - b.charIndex).map((m, i) => ({ ...m, position: i + 1 }));
}

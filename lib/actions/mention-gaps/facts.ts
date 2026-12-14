/**
 * Facts about AeroLeads for pitches, quoted from aeroleads.com pages fetched in
 * this run. The pitch model may only use these, by id; verify.ts enforces it.
 */
import { BRAND_DEFS } from "../../brands";
import { decodeEntities, stripTags } from "../index-audit/html";

/** A fact may describe AeroLeads only: lines naming a competitor are claims about them, so they're dropped. */
const COMPETITOR = new RegExp(`\\b(${BRAND_DEFS.filter((b) => !b.isTarget).flatMap((b) => [b.name, ...b.aliases]).map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "i");
import type { AeroFact } from "./types";

/** Marketing pages that load for crawlers (the programmatic ones get a bot challenge). */
export const FACT_PAGES = [
  "https://aeroleads.com/",
  "https://aeroleads.com/pricing",
  "https://aeroleads.com/compare/aeroleads-vs-apollo",
  "https://aeroleads.com/compare/aeroleads-vs-zoominfo",
  "https://aeroleads.com/compare/aeroleads-vs-lusha",
];
export const MAX_FACTS = 40;
/** Facts per page, so pricing and comparison pages aren't crowded out by the homepage. */
export const MAX_FACTS_PER_PAGE = 10;

const clean = (s: string) => decodeEntities(stripTags(s)).replace(/\s+/g, " ").trim();

/** Useful claim-like lines: list items, paragraphs, table rows and short headings from the main content. */
export function extractAeroFacts(html: string, sourceUrl: string, startId: number): AeroFact[] {
  const body = /<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<body\b[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  const noCode = body.replace(/<(script|style|noscript|svg|nav|footer|header|form)\b[\s\S]*?<\/\1>/gi, " ");
  const lines: string[] = [];
  for (const m of noCode.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    if (!/<td\b/i.test(m[1])) continue; // header row
    // Keep empty cells so columns stay aligned (icons render as empty text).
    const cells = [...m[1].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => clean(c[1]));
    // Comparison rows: "Feature: AeroLeads value" (the second column is AeroLeads; the competitor column is dropped).
    if (cells.length >= 2 && cells[0] && cells[1].length > 1) lines.push(`${cells[0]}: ${cells[1]}`);
  }
  for (const m of noCode.matchAll(/<(li|p|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/gi)) lines.push(clean(m[2]));
  const facts: AeroFact[] = [];
  const seen = new Set<string>();
  for (const raw of lines) {
    const text = raw.replace(/\s+([.,;:])/g, "$1");
    const key = text.toLowerCase();
    if (text.length < 20 || text.length > 220 || seen.has(key)) continue;
    if (!/[a-z]{3}/i.test(text) || /cookie|javascript|loading|sign in|log in|©|privacy|also compare/i.test(text)) continue;
    if (text.endsWith("?") || COMPETITOR.test(text)) continue;
    // Keep lines that say something about the product: numbers, plans, data, features.
    if (facts.length >= MAX_FACTS_PER_PAGE) break;
    if (!/\d|free|credit|verif|email|phone|contact|data|chrome|extension|api|integrat|crm|support|plan|contract|cancel|export|linkedin|accura|profile|lead/i.test(text)) continue;
    seen.add(key);
    facts.push({ id: `F${startId + facts.length}`, text, sourceUrl });
  }
  return facts;
}

/**
 * Pure analysis for the Index Health Audit: per-page issues (including the
 * cross-page ones: duplicate titles, near-duplicate content), the issue table
 * and the ranked fix list. Every number on the page is computed here.
 */
import { similarity } from "./html";
import type { AuditedPage, IssueCode, PageCheck } from "./types";

export const THIN_WORDS = 250;
export const NEAR_DUPLICATE = 0.85;
export const SLOW_MS = 1500;

/** Which pages an issue can be judged on. */
export type Base = "sampled" | "responded" | "readable";

export interface IssueDef {
  code: IssueCode;
  label: string;
  /** Why it can lead to deindexing, in one plain sentence. */
  why: string;
  fix: string;
  severity: "blocks" | "weakens" | "minor" | "coverage";
  base: Base;
}

/** Order = severity order, used to break ties. */
export const ISSUES: IssueDef[] = [
  { code: "challenged", label: "Bot challenge instead of the page", why: "Our crawler got a Cloudflare challenge page (HTTP 403), so we couldn't see this page. If Googlebot is ever challenged too, Google drops the page.", fix: "In Cloudflare, check Security events for Googlebot on these paths and make sure verified bots skip the challenge; allowlist this audit's user agent to finish the check.", severity: "coverage", base: "sampled" },
  { code: "robots_blocked", label: "Listed in sitemap but blocked by robots.txt", why: "The sitemap asks Google to index a URL that robots.txt forbids crawling: a mixed signal.", fix: "Remove robots-blocked URLs from the sitemap, or allow them in robots.txt.", severity: "blocks", base: "sampled" },
  { code: "fetch_error", label: "Failed to load", why: "Timeouts and connection errors look like a broken page to a crawler.", fix: "Find why these URLs time out or reset and fix the server or cache rule.", severity: "blocks", base: "sampled" },
  { code: "non_200", label: "Not a 200 response", why: "Google only indexes pages that answer 200; 404, 410 and 5xx pages drop out.", fix: "Return 200 for live pages, and remove dead URLs from the sitemap.", severity: "blocks", base: "responded" },
  { code: "noindex", label: "noindex (meta robots or X-Robots-Tag)", why: "The page tells Google not to index it while the sitemap asks for indexing.", fix: "Drop noindex from pages you want indexed, or take them out of the sitemap.", severity: "blocks", base: "responded" },
  { code: "canonical_other", label: "Canonical points to another URL", why: "Google indexes the canonical target instead of this URL.", fix: "Make canonicals self-referencing on pages you want indexed; list only canonical URLs in the sitemap.", severity: "blocks", base: "readable" },
  { code: "redirect_chain", label: "Redirect chain (2+ hops)", why: "Chains waste crawl budget and Google may stop following them.", fix: "Point the sitemap and internal links straight at the final URL.", severity: "blocks", base: "responded" },
  { code: "redirect", label: "Sitemap URL redirects", why: "A sitemap should list final URLs; redirecting entries aren't indexed as listed.", fix: "Replace redirecting sitemap entries with their final URLs.", severity: "weakens", base: "responded" },
  { code: "thin_content", label: `Thin content (under ${THIN_WORDS} words of main text)`, why: "Pages with little unique text are often crawled but not indexed, or indexed then dropped.", fix: "Add unique, useful text to thin templates, or noindex and drop them from the sitemap until they have it.", severity: "weakens", base: "readable" },
  { code: "near_duplicate", label: `Near-duplicate of another page in the same template (≥ ${Math.round(NEAR_DUPLICATE * 100)}% similar)`, why: "Google keeps one of a set of near-identical pages and drops the rest.", fix: "Make each template page say something different (data, summary, FAQs), or merge and canonicalize the copies.", severity: "weakens", base: "readable" },
  { code: "duplicate_title", label: "Duplicate title", why: "Identical titles make pages look interchangeable.", fix: "Generate titles from each page's unique fields (name, city, role).", severity: "weakens", base: "readable" },
  { code: "duplicate_description", label: "Duplicate meta description", why: "Identical descriptions are another sign of duplicate pages.", fix: "Write descriptions from each page's own data.", severity: "weakens", base: "readable" },
  { code: "canonical_missing", label: "No canonical tag", why: "Without a canonical, Google picks one itself, which can split or drop pages.", fix: "Add a self-referencing canonical to every indexable template.", severity: "weakens", base: "readable" },
  { code: "slow", label: `Slow server response (over ${SLOW_MS / 1000} s to first byte)`, why: "Slow responses reduce how many pages Google crawls.", fix: "Cache these templates at the edge or speed up their queries.", severity: "weakens", base: "responded" },
  { code: "missing_title", label: "Missing title", why: "A page without a title is a weak candidate for the index.", fix: "Add a title to every template.", severity: "minor", base: "readable" },
  { code: "missing_description", label: "Missing meta description", why: "Not a ranking factor, but often a sign of an unfinished template.", fix: "Add meta descriptions to these templates.", severity: "minor", base: "readable" },
  { code: "missing_h1", label: "Missing H1", why: "Not a deindex cause on its own, but weak page structure.", fix: "Give each template one H1 with the page's subject.", severity: "minor", base: "readable" },
];

/** "Missing H1" → "missing H1": lowercases the first letter only, so acronyms survive. */
export const inSentence = (label: string) => (/^[A-Z][a-z]/.test(label) ? label[0].toLowerCase() + label.slice(1) : label);

export const ISSUE_BY_CODE = new Map(ISSUES.map((d) => [d.code, d]));

export const isResponded = (p: Pick<PageCheck, "status">) => p.status === "done";
export const isReadable = (p: Pick<PageCheck, "status" | "httpStatus" | "wordCount">) => p.status === "done" && p.httpStatus === 200 && p.wordCount !== null;

const norm = (s: string | null) => (s ? s.trim().toLowerCase().replace(/\s+/g, " ") : null);

function counts(values: (string | null)[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
}

/** Adds issues to checked pages. Near-duplicates are compared within a section only. */
export function auditPages(checks: (PageCheck & { sampleRank: number })[]): AuditedPage[] {
  const readable = checks.filter(isReadable);
  const titles = counts(readable.map((p) => norm(p.title)));
  const descriptions = counts(readable.map((p) => norm(p.metaDescription)));

  const best = new Map<string, { url: string; sim: number }>();
  const bySection = new Map<string, typeof readable>();
  for (const p of readable) if (p.fingerprint) bySection.set(p.section, [...(bySection.get(p.section) ?? []), p]);
  for (const group of bySection.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const s = similarity(group[i].fingerprint!, group[j].fingerprint!);
        for (const [a, b] of [[group[i], group[j]], [group[j], group[i]]] as const) {
          const cur = best.get(a.url);
          if (!cur || s > cur.sim) best.set(a.url, { url: b.url, sim: s });
        }
      }
    }
  }

  return checks.map((check) => {
    const p = { ...check, fingerprint: undefined };
    delete p.fingerprint;
    const issues: IssueCode[] = [];
    const add = (c: IssueCode, when: boolean) => when && issues.push(c);
    add("challenged", p.status === "challenged");
    add("robots_blocked", p.status === "blocked_robots");
    add("fetch_error", p.status === "error");
    if (isResponded(p)) {
      add("non_200", p.httpStatus !== 200);
      add("noindex", p.noindex);
      add("redirect_chain", p.redirectChain.length >= 2);
      add("redirect", p.redirectChain.length === 1);
      add("slow", (p.responseMs ?? 0) > SLOW_MS);
    }
    const near = best.get(p.url);
    const isNear = !!near && near.sim >= NEAR_DUPLICATE;
    if (isReadable(p)) {
      add("canonical_other", p.canonicalKind === "other");
      add("canonical_missing", p.canonicalKind === "missing");
      add("thin_content", (p.wordCount ?? 0) < THIN_WORDS);
      add("near_duplicate", isNear);
      add("duplicate_title", (titles.get(norm(p.title) ?? "") ?? 0) > 1);
      add("duplicate_description", (descriptions.get(norm(p.metaDescription) ?? "") ?? 0) > 1);
      add("missing_title", !p.title);
      add("missing_description", !p.metaDescription);
      add("missing_h1", (p.h1Count ?? 0) === 0);
    }
    return { ...p, issues, similarUrl: isNear ? near.url : null, similarity: near ? Math.round(near.sim * 100) / 100 : null };
  });
}

/* ------------------------------------------------------------------ */
/* Report views                                                         */
/* ------------------------------------------------------------------ */

export interface IssueRow {
  def: IssueDef;
  affected: number;
  /** Pages this issue could be judged on. */
  of: number;
  share: number;
  examples: string[];
  /** Affected pages per section. */
  bySection: { section: string; affected: number; of: number }[];
}

export interface AuditReport {
  sampled: number;
  responded: number;
  readable: number;
  challenged: number;
  robotsBlocked: number;
  errors: number;
  /** Readable pages with at least one blocks/weakens issue. */
  readableWithIssue: number;
  rows: IssueRow[];
  fixes: IssueRow[];
  medianWords: number | null;
  medianResponseMs: number | null;
  sections: { section: string; sampled: number; readable: number; challenged: number; robotsBlocked: number; errors: number; responded: number }[];
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

export function buildReport(pages: AuditedPage[]): AuditReport {
  const inBase = (base: Base) => (p: AuditedPage) => (base === "sampled" ? true : base === "responded" ? isResponded(p) : isReadable(p));
  const sectionNames = [...new Set(pages.map((p) => p.section))];

  const rows: IssueRow[] = ISSUES.map((def) => {
    const pool = pages.filter(inBase(def.base));
    const hit = pool.filter((p) => p.issues.includes(def.code));
    return {
      def,
      affected: hit.length,
      of: pool.length,
      share: pool.length ? hit.length / pool.length : 0,
      examples: [...hit].sort((a, b) => a.sampleRank - b.sampleRank).slice(0, 3).map((p) => p.url),
      bySection: sectionNames
        .map((section) => ({ section, affected: hit.filter((p) => p.section === section).length, of: pool.filter((p) => p.section === section).length }))
        .filter((s) => s.affected > 0),
    };
  });

  const severityRank = (d: IssueDef) => ["blocks", "coverage", "weakens", "minor"].indexOf(d.severity);
  const fixes = rows
    .filter((r) => r.affected > 0)
    .sort((a, b) => b.affected - a.affected || severityRank(a.def) - severityRank(b.def))
    .slice(0, 10);

  const readable = pages.filter(isReadable);
  return {
    sampled: pages.length,
    responded: pages.filter(isResponded).length,
    readable: readable.length,
    challenged: pages.filter((p) => p.status === "challenged").length,
    robotsBlocked: pages.filter((p) => p.status === "blocked_robots").length,
    errors: pages.filter((p) => p.status === "error").length,
    readableWithIssue: readable.filter((p) => p.issues.some((c) => ["blocks", "weakens"].includes(ISSUE_BY_CODE.get(c)!.severity))).length,
    rows: rows.filter((r) => r.of > 0),
    fixes,
    medianWords: median(readable.map((p) => p.wordCount ?? 0)),
    medianResponseMs: median(pages.filter(isResponded).map((p) => p.responseMs ?? 0)),
    sections: sectionNames.map((section) => {
      const s = pages.filter((p) => p.section === section);
      return {
        section,
        sampled: s.length,
        responded: s.filter(isResponded).length,
        readable: s.filter(isReadable).length,
        challenged: s.filter((p) => p.status === "challenged").length,
        robotsBlocked: s.filter((p) => p.status === "blocked_robots").length,
        errors: s.filter((p) => p.status === "error").length,
      };
    }),
  };
}

/* ------------------------------------------------------------------ */
/* CSV export                                                           */
/* ------------------------------------------------------------------ */

const CSV_COLUMNS: [string, (p: AuditedPage) => string | number | boolean | null][] = [
  ["url", (p) => p.url],
  ["section", (p) => p.section],
  ["check_status", (p) => p.status],
  ["http_status", (p) => p.httpStatus],
  ["redirect_hops", (p) => p.redirectChain.length],
  ["final_url", (p) => p.finalUrl],
  ["response_ms", (p) => p.responseMs],
  ["noindex", (p) => p.noindex],
  ["meta_robots", (p) => p.metaRobots],
  ["x_robots_tag", (p) => p.xRobotsTag],
  ["canonical_kind", (p) => p.canonicalKind],
  ["canonical", (p) => p.canonical],
  ["title", (p) => p.title],
  ["meta_description", (p) => p.metaDescription],
  ["h1", (p) => p.h1],
  ["h1_count", (p) => p.h1Count],
  ["word_count", (p) => p.wordCount],
  ["internal_links", (p) => p.internalLinks],
  ["most_similar_url", (p) => p.similarUrl],
  ["similarity", (p) => p.similarity],
  ["issues", (p) => p.issues.join(" ")],
  ["error", (p) => p.error],
  ["checked_at", (p) => p.checkedAt],
];

export function csvCell(v: string | number | boolean | null): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // Quote when needed; neutralize spreadsheet formulas.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(pages: AuditedPage[]): string {
  const lines = [CSV_COLUMNS.map(([h]) => h).join(",")];
  for (const p of [...pages].sort((a, b) => a.sampleRank - b.sampleRank)) lines.push(CSV_COLUMNS.map(([, f]) => csvCell(f(p))).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

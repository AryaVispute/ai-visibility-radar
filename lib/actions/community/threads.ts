/**
 * Community Radar: searches and thread reading. Everything here works on
 * Google's search results only (title, snippet, URL, date): Reddit and Quora
 * pages are never fetched. Pure, so it's unit-tested.
 */
import { BRAND_DEFS } from "../../brands";
import { BRANDS, OWN_BRAND, type Brand } from "../../types";
import type { SearchHit } from "../mention-gaps/types";
import type { CommunityQuery, Intent, Platform, Thread } from "./types";

/** At most this many searches per run (Serper free credits). */
export const MAX_SEARCHES = 15;
export const TOP_N = 20;
/** Google time filter: past 6 months, about when Reddit archives a thread (no more replies). */
export const RECENCY = { tbs: "qdr:m6", label: "past 6 months" } as const;

const REDDIT_TOPICS = [
  "best email finder",
  "Apollo alternative",
  "Lusha alternative",
  "ZoomInfo alternative",
  "find work emails",
  "lead gen tool for small team",
  "recruiter contact info tool",
  "find phone numbers of prospects",
];
const QUORA_TOPICS = ["best email finder tool", "Apollo alternative", "how to find someone's work email", "best B2B contact database"];

export const QUERIES: CommunityQuery[] = [
  ...REDDIT_TOPICS.map((t) => ({ text: t, platform: "reddit" as const })),
  ...QUORA_TOPICS.map((t) => ({ text: t, platform: "quora" as const })),
];

if (QUERIES.length > MAX_SEARCHES) throw new Error(`Community Radar has ${QUERIES.length} queries; the cap is ${MAX_SEARCHES}.`);

export const searchText = (q: CommunityQuery) => `site:${q.platform}.com ${q.text}`;

/* ------------------------------------------------------------------ */
/* Reading one result                                                   */
/* ------------------------------------------------------------------ */

const GOOGLE_REDIRECT = /^https:\/\/www\.google\.com\/goto\?/;
export const isGoogleRedirect = (url: string) => GOOGLE_REDIRECT.test(url);

/** Why a result isn't a thread we can use, or null. */
export function threadExcludeReason(url: string, platform: Platform): string | null {
  if (GOOGLE_REDIRECT.test(url)) return null; // Google only returns the searched site for site: queries
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "not a valid URL";
  }
  const host = u.hostname.replace(/^www\./, "");
  if (platform === "reddit") {
    if (!/(^|\.)reddit\.com$/.test(host)) return "not on reddit.com";
    return /^\/r\/[^/]+\/comments\/[a-z0-9]+/i.test(u.pathname) ? null : "not a Reddit thread (profile, subreddit or wiki page)";
  }
  if (host !== "quora.com") return "a Quora Space or other subdomain, not a question";
  if (/^\/(profile|topic|search|q|spaces?|unanswered)\b/i.test(u.pathname) || u.pathname === "/") return "not a Quora question";
  return null;
}

/** Canonical thread URL: no query, no fragment, Quora answers folded into their question. */
export function canonicalThreadUrl(url: string): string {
  if (GOOGLE_REDIRECT.test(url)) return url;
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  u.hostname = u.hostname.replace(/^(old|new|np|m)\./, "www.");
  if (/quora\.com$/.test(u.hostname)) u.pathname = u.pathname.replace(/\/answers?\/.*$/i, "");
  return u.toString().replace(/\/$/, "");
}

export function communityOf(url: string, platform: Platform): string | null {
  if (platform !== "reddit" || GOOGLE_REDIRECT.test(url)) return null;
  const m = /\/r\/([^/]+)\//i.exec(new URL(url).pathname);
  return m ? `r/${m[1]}` : null;
}

/** Drops " : r/sales", " - Reddit", " - Quora" and similar suffixes Google adds. */
export function cleanTitle(title: string): string {
  return title
    .replace(/\s*[:|–—-]\s*r\/\w+\s*$/i, "")
    .replace(/\s+[|–—-]\s+(Reddit|Quora)\s*$/i, "")
    .replace(/\s*:\s*$/, "")
    .trim();
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "3 days ago" or "Mar 2, 2026" → YYYY-MM-DD, relative to `now`. Null when Google gave no usable date. */
export function parseResultDate(text: string | null | undefined, now: Date): string | null {
  if (!text) return null;
  const rel = /^(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago$/i.exec(text.trim());
  if (rel) {
    const n = Number(rel[1]);
    const d = new Date(now);
    const unit = rel[2].toLowerCase();
    if (unit === "minute" || unit === "hour") return d.toISOString().slice(0, 10);
    if (unit === "day") d.setUTCDate(d.getUTCDate() - n);
    if (unit === "week") d.setUTCDate(d.getUTCDate() - 7 * n);
    if (unit === "month") d.setUTCMonth(d.getUTCMonth() - n);
    if (unit === "year") d.setUTCFullYear(d.getUTCFullYear() - n);
    return d.toISOString().slice(0, 10);
  }
  const abs = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/.exec(text.trim());
  if (abs) {
    const m = MONTHS.indexOf(abs[1].toLowerCase());
    if (m < 0) return null;
    return new Date(Date.UTC(Number(abs[3]), m, Number(abs[2]))).toISOString().slice(0, 10);
  }
  return null;
}

/** "10+ comments" → 10, "1 comment" → 1. */
export function parseComments(displayed: string | null | undefined): number | null {
  const m = /(\d[\d,]*)\+?\s+(comments?|answers?|replies)/i.exec(displayed ?? "");
  return m ? Number(m[1].replace(/,/g, "")) : null;
}

/* ------------------------------------------------------------------ */
/* Brands and intent (rules, no model)                                  */
/* ------------------------------------------------------------------ */

/** Ordinary words that are also brand names: matched only with their exact casing. */
const COMMON_WORDS = new Set(["apollo", "hunter", "snov"]);
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Tracked brands named in text. "Apollo"/"Hunter" need their capital letter; "apollo.io", "lusha", "zoominfo" match in any case. */
export function brandsIn(text: string): { competitors: Brand[]; aeroleads: boolean } {
  const found = new Set<Brand>();
  for (const def of BRAND_DEFS) {
    for (const alias of [def.name, ...def.aliases]) {
      const flags = COMMON_WORDS.has(alias.toLowerCase()) ? "u" : "iu";
      if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(alias)}(?![\\p{L}\\p{N}])`, flags).test(text)) {
        found.add(def.name);
        break;
      }
    }
  }
  return { competitors: BRANDS.filter((b) => b !== OWN_BRAND && found.has(b)), aeroleads: found.has(OWN_BRAND) };
}

const COMPARE = /\bvs\.?\b|\bversus\b|\bcompar(e|ed|es|ing|ison)\b|\bbetter than\b|\bor\b.{1,30}\?/i;
const ASK = /\?|\b(best|recommend\w*|suggest\w*|looking for|any (good|one|ideas)|alternatives?|which (tool|one|service)|what (tool|tools|do you use|are you using|service)|need (a|an|help)|how (do|can|to) (i|you|we) (find|get))\b/i;
const COMPLAIN = /\b(scam|worst|terrible|awful|horrible|garbage|hate|ripped off|overpriced|too expensive|refund|cancel\w*|frustrat\w*|inaccurate|bounc\w*|useless|sucks?|disappoint\w*|waste of money)\b/i;

/**
 * What the person wants, from the title (and snippet when the title is unclear):
 * comparing tools, asking for a recommendation, complaining, or other.
 */
export function intentOf(title: string, snippet: string, competitors: number): Intent {
  const head = title;
  if (COMPARE.test(head) && (competitors >= 2 || /\bvs\.?\b|versus|compar/i.test(head))) return "comparison";
  if (ASK.test(head)) return "recommendation";
  if (COMPLAIN.test(head)) return "complaint";
  if (ASK.test(snippet.slice(0, 160))) return "recommendation";
  if (COMPLAIN.test(snippet)) return "complaint";
  return "other";
}

/** Words that put a thread in our topic. Without one ("Apollo 13", "Hunter x Hunter") it's off-topic. */
const TOPIC = /\b(e-?mails?|phone|mobiles?|contacts?|leads?|lead[- ]gen\w*|prospect\w*|sales|sell\w*|b2b|outreach|outbound|crm|recruit\w*|sourcing|enrich\w*|data(base)?|cold|sdrs?|gtm|lists?|decision[- ]makers?|finder|lookup)\b/i;

/** A tracked tool named next to a buying word ("Free alternative to Apollo?") is on-topic too. */
const TOOL_TALK = /\b(alternatives?|vs\.?|versus|tools?|software|pricing|price|plans?|subscription|trial|credits?)\b/i;

export function isOnTopic(title: string, snippet: string): boolean {
  if (TOPIC.test(title) || TOPIC.test(snippet)) return true;
  const text = `${title}\n${snippet}`;
  return TOOL_TALK.test(text) && brandsIn(text).competitors.length > 0;
}

/** Re-reads a stored thread with the current rules (brands, intent, score); rank is cleared. */
export function reassess(t: Thread, now: Date): Thread {
  const { competitors, aeroleads } = brandsIn(`${t.title}\n${t.snippet}`);
  const next = { ...t, competitors, aeroleadsNamed: aeroleads, intent: intentOf(t.title, t.snippet, competitors.length), rank: null };
  return { ...next, score: scoreThread(next, now) };
}

/* ------------------------------------------------------------------ */
/* Score and rank                                                       */
/* ------------------------------------------------------------------ */

const INTENT_POINTS: Record<Intent, number> = { recommendation: 30, comparison: 26, complaint: 20, other: 0 };

/** Points for how recent the thread is. Undated results are inside the search window, so they get the window's points. */
export function recencyPoints(postedAt: string | null, now: Date): number {
  if (!postedAt) return 14;
  const days = (now.getTime() - Date.parse(`${postedAt}T00:00:00Z`)) / 86_400_000;
  return days <= 7 ? 30 : days <= 30 ? 24 : days <= 90 ? 16 : days <= 180 ? 8 : 0;
}

/**
 * Score 0–100: recency (≤30), buying intent (≤30), competitors named (8 each, ≤24),
 * AeroLeads not named yet (10), Google position (≤6).
 */
export function scoreThread(t: Pick<Thread, "postedAt" | "intent" | "competitors" | "aeroleadsNamed" | "bestPosition">, now: Date): number {
  const position = Math.max(0, 6 - Math.floor((t.bestPosition - 1) / 2));
  return Math.min(100, recencyPoints(t.postedAt, now) + INTENT_POINTS[t.intent] + Math.min(3, t.competitors.length) * 8 + (t.aeroleadsNamed ? 0 : 10) + position);
}

const titleKey = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Merges hits into unique threads (best position first), drops non-threads, scores and ranks the top 20. */
export function threadsFrom(hits: (SearchHit & { platform: Platform })[], now: Date): { threads: Thread[]; excluded: { url: string; reason: string }[] } {
  const byKey = new Map<string, Thread>();
  const excluded: { url: string; reason: string }[] = [];
  for (const h of [...hits].sort((a, b) => a.position - b.position)) {
    const reason = threadExcludeReason(h.url, h.platform);
    if (reason) {
      if (!excluded.some((e) => e.url === h.url)) excluded.push({ url: h.url, reason });
      continue;
    }
    const url = canonicalThreadUrl(h.url);
    const title = cleanTitle(h.title);
    if (!isOnTopic(title, h.snippet)) {
      if (!excluded.some((e) => e.url === h.url)) excluded.push({ url: h.url, reason: `off-topic: "${title.slice(0, 60)}"` });
      continue;
    }
    // Redirect links differ per search, so threads are also matched by platform + title.
    const key = GOOGLE_REDIRECT.test(url) ? `${h.platform}:${titleKey(title)}` : url;
    const sameTitle = [...byKey.values()].find((t) => t.platform === h.platform && titleKey(t.title) === titleKey(title));
    const existing = byKey.get(key) ?? sameTitle;
    if (existing) {
      if (!existing.queries.includes(h.keyword)) existing.queries.push(h.keyword);
      if (GOOGLE_REDIRECT.test(existing.url) && !GOOGLE_REDIRECT.test(url)) {
        existing.url = url;
        existing.community = communityOf(url, h.platform);
      }
      continue;
    }
    const { competitors, aeroleads } = brandsIn(`${title}\n${h.snippet}`);
    const postedAt = parseResultDate(h.date, now);
    const t: Thread = {
      url,
      platform: h.platform,
      community: communityOf(url, h.platform),
      title,
      snippet: h.snippet,
      postedAt,
      dateText: postedAt ? h.date! : RECENCY.label,
      comments: parseComments(h.displayedLink),
      queries: [h.keyword],
      bestPosition: h.position,
      competitors,
      aeroleadsNamed: aeroleads,
      intent: intentOf(title, h.snippet, competitors.length),
      score: 0,
      rank: null,
    };
    t.score = scoreThread(t, now);
    byKey.set(key, t);
  }
  return { threads: rankThreads([...byKey.values()]), excluded };
}

/* ------------------------------------------------------------------ */
/* Google redirect links → direct thread URLs                           */
/* ------------------------------------------------------------------ */

const ELLIPSIS = /\s*(\.\.\.|…)\s*$/;
const words = (t: string) => titleKey(cleanTitle(t).replace(ELLIPSIS, "")).split(" ").filter(Boolean);

/**
 * Exact-title search for a thread Google gave only as a redirect link. No time filter:
 * without one, Google returns direct reddit.com / quora.com links.
 */
export function resolveQuery(t: Pick<Thread, "platform" | "title">): string {
  const terms = cleanTitle(t.title).replace(ELLIPSIS, "").replace(/[^\p{L}\p{N}\s']/gu, " ").split(/\s+/).filter(Boolean);
  return `site:${t.platform}.com "${terms.slice(0, 10).join(" ")}"`;
}

/**
 * The direct URL among the hits whose title is the same as the thread's. Google cuts long titles,
 * so a shorter title may be a prefix of the longer one (at least 4 words), but our title may be the
 * shorter one only when Google cut it with "..." (a complete "What tools are you using?" must not
 * match "What tools are you using on a daily basis"). Null when none match.
 */
export function matchDirectUrl(t: Pick<Thread, "platform" | "title">, hits: Pick<SearchHit, "url" | "title">[]): string | null {
  const want = words(t.title);
  const wantCut = ELLIPSIS.test(cleanTitle(t.title));
  for (const h of hits) {
    if (isGoogleRedirect(h.url) || threadExcludeReason(h.url, t.platform)) continue;
    const got = words(h.title);
    const n = Math.min(want.length, got.length);
    if (n < 4 || want.slice(0, n).join(" ") !== got.slice(0, n).join(" ")) continue;
    if (want.length < got.length && !wantCut) continue;
    return canonicalThreadUrl(h.url);
  }
  return null;
}

/**
 * Applies resolved URLs: a resolved thread gets its direct URL and community; a thread whose
 * direct URL is already listed is merged into it; redirect-only threads are dropped (reason given).
 */
export function applyResolved(threads: Thread[], resolved: Map<string, string | null>): { threads: Thread[]; dropped: { url: string; reason: string }[] } {
  const out: Thread[] = [];
  const dropped: { url: string; reason: string }[] = [];
  const byUrl = new Map<string, Thread>();
  for (const t of threads) if (!isGoogleRedirect(t.url)) byUrl.set(t.url, t);
  for (const t of threads) {
    if (!isGoogleRedirect(t.url)) {
      out.push(t);
      continue;
    }
    const direct = resolved.get(t.url);
    if (!direct) {
      const label = `"${t.title.slice(0, 60)}"`;
      dropped.push({ url: t.url, reason: resolved.has(t.url) ? `Google redirect link with no matching direct URL: ${label}` : `Google redirect link, not looked up (search cap): ${label}` });
      continue;
    }
    const same = byUrl.get(direct);
    if (same) {
      for (const q of t.queries) if (!same.queries.includes(q)) same.queries.push(q);
      same.bestPosition = Math.min(same.bestPosition, t.bestPosition);
      continue;
    }
    const next = { ...t, url: direct, community: communityOf(direct, t.platform) };
    byUrl.set(direct, next);
    out.push(next);
  }
  return { threads: out, dropped };
}

const LOOKUP_LINE = /Redirect links: \d+ found, \d+ resolved with (\d+) searches/;

/** Exact-title lookups that replaced redirect links, read from the run log (a full run or --resolve-links). */
export function redirectLookups(log: string[]): number {
  return log.reduce((n, line) => n + Number(LOOKUP_LINE.exec(line)?.[1] ?? 0), 0);
}

/** Top 20 by score; ties go to the better Google position. Threads with no buying intent aren't ranked. */
export function rankThreads(threads: Thread[]): Thread[] {
  const out = threads.map((t) => ({ ...t, rank: null as number | null }));
  out
    .filter((t) => t.intent !== "other")
    .sort((a, b) => b.score - a.score || a.bestPosition - b.bestPosition || a.url.localeCompare(b.url))
    .slice(0, TOP_N)
    .forEach((t, i) => (t.rank = i + 1));
  return out;
}

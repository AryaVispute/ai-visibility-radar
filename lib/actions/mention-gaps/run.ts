/**
 * Mention Gap Finder pipeline. Each step works on plain objects, so the CLI
 * runs them in one go and the admin button runs them in chunks (store.ts).
 *   search → candidates → AeroLeads facts → fetch pages → rank → pitch drafts
 * Nothing is sent: drafts are for a person to review.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { callModel, INSIGHT_PROVIDER_ORDER, loadClassifiers, nextClassifier } from "../../analysis/llm-classify";
import { parseJsonObject } from "../../analysis/schema";
import { freshSnapshot } from "../../data/supabase";
import { buildGapList } from "../../data/views";
import { dataSourceName } from "../../config";
import { COLUMNS, toModel, type ModelRow } from "../../supabase/mappers";
import { getServerClient } from "../../supabase/server";
import type { Model } from "../../types";
import { isBotChallenge, MENTION_GAPS_USER_AGENT, politeGet } from "../index-audit/fetcher";
import { isAllowed, parseRobots, type Robots } from "../index-audit/robots";
import { extractAeroFacts, FACT_PAGES, MAX_FACTS } from "./facts";
import { buildKeywords } from "./keywords";
import { RunLog } from "../run-log";
import { vendorByDomain, toolNameKeys } from "../vendors";
import { excludeReason, pageType, readArticle, scoreOpportunity, TOP_N } from "./page";
import { PITCH_MAX_TOKENS, pitchPrompt, pitchSchema, verifyPitch } from "./pitch";
import { searchUs } from "./serper";
import type { AeroFact, GapPage, GapPrivate, GapRunMeta, Keyword, SearchHit } from "./types";

const UA = MENTION_GAPS_USER_AGENT;
/** Unique result pages fetched per run. */
export const MAX_PAGES = 100;
const MAX_HOPS = 5;
const nowIso = () => new Date().toISOString();

/* ------------------------------------------------------------------ */
/* Keywords and search                                                  */
/* ------------------------------------------------------------------ */

/** Fixed US keywords plus the radar's gap questions (latest run, most competitors first). */
export async function loadKeywords(log: (m: string) => void = () => {}): Promise<Keyword[]> {
  let gaps: string[] = [];
  if (dataSourceName() === "supabase") {
    // Uncached read: this runs in scripts and route handlers, not in a cached page.
    const list = buildGapList(await freshSnapshot(), {}) ?? [];
    gaps = [...list].sort((a, b) => b.gapResponses.length - a.gapResponses.length || b.competitors.length - a.competitors.length).map((g) => g.prompt.text);
    log(`Radar gap questions (latest run): ${gaps.length}`);
  } else {
    log("DATA_SOURCE isn't supabase: no radar gap questions, fixed keywords only.");
  }
  return buildKeywords(gaps);
}

const normalize = (url: string) => {
  const u = new URL(url);
  u.hash = "";
  for (const k of [...u.searchParams.keys()]) if (/^utm_|^ref$|^srsltid$/i.test(k)) u.searchParams.delete(k);
  return u.toString().replace(/\/$/, "");
};

/** Merges hits into unique pages (best position first), drops vendors and communities, caps the rest. */
export function candidatesFrom(hits: SearchHit[]): { pages: GapPage[]; excluded: GapRunMeta["excluded"] } {
  const byUrl = new Map<string, GapPage>();
  const excluded: GapRunMeta["excluded"] = [];
  const sorted = [...hits].sort((a, b) => a.position - b.position);
  for (const h of sorted) {
    let url: string;
    try {
      url = normalize(h.url);
    } catch {
      continue;
    }
    const existing = byUrl.get(url);
    if (existing) {
      if (!existing.keywords.includes(h.keyword)) existing.keywords.push(h.keyword);
      continue;
    }
    const reason = excludeReason(url);
    if (reason) {
      if (!excluded.some((e) => e.url === url)) excluded.push({ url, reason });
      continue;
    }
    byUrl.set(url, {
      url,
      host: new URL(url).hostname.replace(/^www\./, ""),
      searchTitle: h.title,
      keywords: [h.keyword],
      bestPosition: h.position,
      fetchStatus: "pending",
      httpStatus: null,
      finalUrl: null,
      title: null,
      pageType: null,
      wordCount: null,
      competitors: [],
      aeroleadsPresent: false,
      vendorBlog: false,
      vendorReason: null,
      score: null,
      rank: null,
      error: null,
    });
  }
  const pages = [...byUrl.values()];
  for (const p of pages.slice(MAX_PAGES)) excluded.push({ url: p.url, reason: `over the ${MAX_PAGES}-page cap` });
  return { pages: pages.slice(0, MAX_PAGES), excluded };
}

export async function runSearches(keywords: Keyword[], log: (m: string) => void = () => {}): Promise<SearchHit[]> {
  const hits: SearchHit[] = [];
  for (const k of keywords) {
    const found = await searchUs(k.text);
    log(`  search "${k.text}" → ${found.length} results`);
    hits.push(...found);
  }
  return hits;
}

/* ------------------------------------------------------------------ */
/* Polite fetching                                                      */
/* ------------------------------------------------------------------ */

/** robots.txt per host for this crawler. 4xx = no rules; 5xx or network error = treat as disallowed. */
export class RobotsCache {
  private cache = new Map<string, Robots | "allow-all" | "deny-all">();

  async allowed(url: string): Promise<boolean> {
    const u = new URL(url);
    let entry = this.cache.get(u.host);
    if (!entry) {
      try {
        const r = await politeGet(`${u.protocol}//${u.host}/robots.txt`, "text/plain,*/*;q=0.5", UA);
        entry = r.status === 200 ? parseRobots(r.body.slice(0, 200_000)) : r.status >= 400 && r.status < 500 ? "allow-all" : "deny-all";
      } catch {
        entry = "deny-all";
      }
      this.cache.set(u.host, entry);
    }
    if (entry === "allow-all") return true;
    if (entry === "deny-all") return false;
    return isAllowed(entry, UA, url);
  }
}

type Fetched =
  | { kind: "ok"; status: number; finalUrl: string; html: string }
  | { kind: "blocked_robots" | "challenged" | "http_error" | "not_html" | "error"; status: number | null; finalUrl: string | null; message: string };

export async function fetchHtml(url: string, robots: RobotsCache): Promise<Fetched> {
  let current = url;
  try {
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      if (!(await robots.allowed(current))) return { kind: "blocked_robots", status: null, finalUrl: current, message: "robots.txt disallows this URL" };
      const r = await politeGet(current, undefined, UA);
      const location = r.headers.get("location");
      if (r.status >= 300 && r.status < 400 && location) {
        current = new URL(location, current).toString();
        continue;
      }
      if (isBotChallenge(r)) return { kind: "challenged", status: r.status, finalUrl: current, message: "bot challenge; not retried" };
      if (r.status !== 200) return { kind: "http_error", status: r.status, finalUrl: current, message: `HTTP ${r.status}` };
      if (!/html/i.test(r.headers.get("content-type") ?? "html")) return { kind: "not_html", status: r.status, finalUrl: current, message: "not an HTML page" };
      return { kind: "ok", status: r.status, finalUrl: current, html: r.body };
    }
    return { kind: "error", status: null, finalUrl: current, message: "too many redirects" };
  } catch (err) {
    const message = err instanceof Error ? (err.name === "TimeoutError" ? "timed out after 20 s" : err.message) : String(err);
    return { kind: "error", status: null, finalUrl: current, message: message.slice(0, 200) };
  }
}

/** AeroLeads facts from aeroleads.com marketing pages (those load; programmatic pages are challenged). */
export async function loadFacts(robots: RobotsCache, log: (m: string) => void = () => {}): Promise<AeroFact[]> {
  const facts: AeroFact[] = [];
  const seen = new Set<string>();
  for (const url of FACT_PAGES) {
    const f = await fetchHtml(url, robots);
    if (f.kind !== "ok") {
      log(`  facts: ${url} skipped (${f.message})`);
      continue;
    }
    for (const fact of extractAeroFacts(f.html, url, facts.length + 1)) {
      const key = fact.text.toLowerCase();
      if (seen.has(key) || facts.length >= MAX_FACTS) continue;
      seen.add(key);
      facts.push({ ...fact, id: `F${facts.length + 1}` });
    }
    log(`  facts: ${url} → ${facts.length} total`);
  }
  return facts;
}

export function emptyPrivate(url: string): GapPrivate {
  return { url, author: null, authorSource: null, contactUrl: null, writeForUsUrl: null, pitchSubject: null, pitchBody: null, pitchFactIds: [], pitchModel: null, pitchStatus: "none", pitchNote: null };
}

/** Fetches one candidate and reads it. Returns the updated public page and its private details. */
export async function checkCandidate(page: GapPage, robots: RobotsCache, toolKeys: Set<string> = toolNameKeys([])): Promise<{ page: GapPage; priv: GapPrivate }> {
  const f = await fetchHtml(page.url, robots);
  const priv = emptyPrivate(page.url);
  if (f.kind !== "ok") return { page: { ...page, fetchStatus: f.kind, httpStatus: f.status, finalUrl: f.finalUrl, error: f.message }, priv };
  const a = readArticle(f.html, f.finalUrl);
  const title = a.title ?? page.searchTitle;
  return {
    page: {
      ...page,
      fetchStatus: "ok",
      httpStatus: f.status,
      finalUrl: f.finalUrl,
      title,
      pageType: pageType(f.finalUrl, title),
      wordCount: a.wordCount,
      competitors: a.competitors,
      aeroleadsPresent: a.aeroleadsPresent,
      ...tagVendor({ host: page.host, ownProduct: a.vendorBlog }, toolKeys),
      error: null,
    },
    priv: { ...priv, author: a.author, authorSource: a.authorSource, contactUrl: a.contactUrl, writeForUsUrl: a.writeForUsUrl },
  };
}

/** Vendor flag from the domain first, then the page heuristic (the article lists the site's own product). */
export function tagVendor(p: { host: string; ownProduct: boolean }, toolKeys: Set<string>): Pick<GapPage, "vendorBlog" | "vendorReason"> {
  const reason = vendorByDomain(p.host, toolKeys) ?? (p.ownProduct ? "lists own product" : null);
  return { vendorBlog: reason !== null, vendorReason: reason };
}

/** Tracked brands plus tools the radar's AI answers named (discovered_brands), when Supabase is available. */
export async function loadToolKeys(log: (m: string) => void = () => {}): Promise<Set<string>> {
  if (dataSourceName() !== "supabase") return toolNameKeys([]);
  const { data, error } = await getServerClient().from("discovered_brands").select("name").limit(2000);
  if (error) {
    log(`Discovered tools unavailable (${error.message}); using tracked brands and the vendor list only.`);
    return toolNameKeys([]);
  }
  const names = ((data ?? []) as { name: string }[]).map((d) => d.name);
  log(`Tool names for vendor tagging: ${names.length} discovered + tracked brands`);
  return toolNameKeys(names);
}

/**
 * Scores every page and ranks the top opportunities 1..20: independent
 * publishers first (review sites, media, blogs, directories), then vendor
 * blogs, each by score. Pure.
 */
export function rankPages(pages: GapPage[]): GapPage[] {
  const scored = pages.map((p) => ({ ...p, score: p.fetchStatus === "ok" ? scoreOpportunity(p) : null, rank: null as number | null }));
  const top = scored
    .filter((p) => p.score !== null)
    .sort((a, b) => Number(a.vendorBlog) - Number(b.vendorBlog) || b.score! - a.score! || a.bestPosition - b.bestPosition || a.url.localeCompare(b.url))
    .slice(0, TOP_N);
  top.forEach((p, i) => (p.rank = i + 1));
  return scored;
}

/* ------------------------------------------------------------------ */
/* Pitch drafts (free models only)                                      */
/* ------------------------------------------------------------------ */

export async function loadPitchModels() {
  const { data, error } = await getServerClient().from("models").select(COLUMNS.models);
  if (error) throw new Error(`Couldn't load models: ${error.message}`);
  const models = ((data ?? []) as unknown as ModelRow[]).map(toModel) as Model[];
  return loadClassifiers(models, INSIGHT_PROVIDER_ORDER);
}

/** One draft (one retry if the model's reply fails the checks). Returns the private record updated. */
export async function draftPitch(
  page: GapPage,
  priv: GapPrivate,
  facts: AeroFact[],
  classifiers: Awaited<ReturnType<typeof loadPitchModels>>,
  deadline: number,
): Promise<GapPrivate | "deferred" | "exhausted"> {
  const input = { title: page.title ?? page.searchTitle, url: page.finalUrl ?? page.url, host: page.host, competitors: page.competitors, author: priv.author, facts };
  if (facts.length === 0) return { ...priv, pitchStatus: "skipped", pitchNote: "No AeroLeads facts could be loaded from aeroleads.com." };
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = nextClassifier(classifiers);
    if (!c) return "exhausted";
    const prompt = pitchPrompt(input) + (attempt ? `\n\nYour previous draft was rejected: ${note}. Fix that and reply with only the JSON object.` : "");
    const res = await callModel(c, prompt, deadline, { runId: null, purpose: "insight", maxOutputTokens: PITCH_MAX_TOKENS });
    if (res.kind === "deferred") return "deferred";
    if (res.kind === "no_budget" || res.kind === "daily") continue;
    if (res.kind === "error") {
      note = res.message.slice(0, 120);
      continue;
    }
    try {
      const pitch = pitchSchema.parse(parseJsonObject(res.text));
      const reason = verifyPitch(pitch, input);
      if (!reason) return { ...priv, pitchSubject: pitch.subject, pitchBody: pitch.body, pitchFactIds: pitch.fact_ids, pitchModel: c.model.displayName, pitchStatus: "ok", pitchNote: null };
      note = reason;
    } catch {
      note = "reply wasn't valid JSON in the required shape";
    }
  }
  return { ...priv, pitchStatus: "rejected", pitchNote: `Draft rejected twice: ${note}.` };
}

/* ------------------------------------------------------------------ */
/* CLI: the whole run in memory                                         */
/* ------------------------------------------------------------------ */

export function newMeta(source: GapRunMeta["source"], keywords: Keyword[]): GapRunMeta {
  return {
    id: randomUUID(),
    status: "searching",
    source,
    startedAt: nowIso(),
    finishedAt: null,
    searchProvider: "serper",
    keywords,
    queriesUsed: 0,
    resultsSeen: 0,
    excluded: [],
    facts: [],
    userAgent: UA,
    error: null,
  };
}

export async function runInMemory(print: (m: string) => void = () => {}) {
  const runLog = new RunLog(print);
  const log = runLog.add;
  const keywords = await loadKeywords(log);
  const meta = newMeta("cli", keywords);
  log(`Keywords (${keywords.length}): ${keywords.map((k) => k.text).join(" | ")}`);
  const hits = await runSearches(keywords, log);
  const { pages: candidates, excluded } = candidatesFrom(hits);
  Object.assign(meta, { queriesUsed: keywords.length, resultsSeen: hits.length, excluded, status: "fetching" });
  log(`${hits.length} results → ${candidates.length} pages to fetch, ${excluded.length} excluded`);

  const robots = new RobotsCache();
  const toolKeys = await loadToolKeys(log);
  meta.facts = await loadFacts(robots, log);
  const pages: GapPage[] = [];
  const privs = new Map<string, GapPrivate>();
  for (const [i, c] of candidates.entries()) {
    const { page, priv } = await checkCandidate(c, robots, toolKeys);
    pages.push(page);
    privs.set(page.url, priv);
    log(`[${String(i + 1).padStart(3)}/${candidates.length}] ${page.fetchStatus.padEnd(14)} ${page.url.slice(0, 90)}${page.fetchStatus === "ok" ? `  ${page.competitors.length} competitors${page.aeroleadsPresent ? ", AeroLeads present" : ""}` : ""}`);
  }
  const ranked = rankPages(pages);

  meta.status = "pitching";
  const classifiers = await loadPitchModels();
  const deadline = Date.now() + 30 * 60_000;
  for (const page of ranked.filter((p) => p.rank !== null).sort((a, b) => a.rank! - b.rank!)) {
    const out = await draftPitch(page, privs.get(page.url)!, meta.facts, classifiers, deadline);
    if (out === "deferred" || out === "exhausted") {
      privs.set(page.url, { ...privs.get(page.url)!, pitchStatus: "skipped", pitchNote: out === "exhausted" ? "Free model limits used up for today." : "Ran out of time." });
      log(`  pitch #${page.rank} ${page.host}: skipped (${out === "exhausted" ? "free model limits used up" : "out of time"})`);
      continue;
    }
    privs.set(page.url, out);
    log(`  pitch #${page.rank} ${page.host}: ${out.pitchStatus}${out.pitchNote ? ` (${out.pitchNote})` : ""}`);
  }
  meta.status = "done";
  meta.finishedAt = nowIso();
  log("Run finished.");
  meta.log = runLog.stored();
  return { result: { meta, pages: ranked }, privates: [...privs.values()] };
}

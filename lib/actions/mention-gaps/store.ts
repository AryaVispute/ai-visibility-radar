/**
 * Supabase storage for the Mention Gap Finder (migration 0007). Writes and the
 * admin-only contacts table use the service role; public reads go through read.ts.
 */
import "server-only";
import { getServerClient } from "../../supabase/server";
import { appendLog, isMissingColumn, logLine } from "../run-log";
import type { Brand } from "../../types";
import {
  candidatesFrom,
  checkCandidate,
  draftPitch,
  emptyPrivate,
  loadFacts,
  loadKeywords,
  loadPitchModels,
  loadToolKeys,
  newMeta,
  rankPages,
  RobotsCache,
  runSearches,
} from "./run";
import type { GapPage, GapPrivate, GapResult, GapRunMeta } from "./types";

export class GapTablesMissingError extends Error {
  constructor(migration = "0007_mention_gaps.sql") {
    super(`The Mention Gap Finder tables are missing or out of date. Run supabase/migrations/${migration} in the Supabase SQL Editor.`);
  }
}
export class GapBusyError extends Error {
  constructor() {
    super("Another request is working on this run. Try again in a minute.");
  }
}

const db = () => getServerClient();
const LEASE_MS = 120_000;
const nowIso = () => new Date().toISOString();

export function fail(what: string, error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205") throw new GapTablesMissingError();
  if (isMissingColumn(error)) throw new GapTablesMissingError("0008_community_radar.sql");
  throw new Error(`Couldn't ${what}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

/* ------------------------------------------------------------------ */
/* Mappers                                                              */
/* ------------------------------------------------------------------ */

export const RUN_COLUMNS = "id, status, source, search_provider, keywords, queries_used, results_seen, excluded, facts, user_agent, error, started_at, finished_at";
export const PAGE_COLUMNS =
  "url, host, search_title, keywords, best_position, fetch_status, http_status, final_url, title, page_type, word_count, competitors, aeroleads_present, vendor_blog, vendor_reason, score, rank, error";
export const CONTACT_COLUMNS = "url, author, author_source, contact_url, write_for_us_url, pitch_subject, pitch_body, pitch_fact_ids, pitch_model, pitch_status, pitch_note";

export interface RunRow {
  id: string;
  status: GapRunMeta["status"];
  source: GapRunMeta["source"];
  search_provider: "serper";
  keywords: GapRunMeta["keywords"];
  queries_used: number;
  results_seen: number;
  excluded: GapRunMeta["excluded"];
  facts: GapRunMeta["facts"];
  user_agent: string;
  error: string | null;
  /** Missing on tables from before migration 0008. */
  log?: string[] | null;
  started_at: string;
  finished_at: string | null;
}

export const toMeta = (r: RunRow): GapRunMeta => ({
  id: r.id,
  status: r.status,
  source: r.source,
  searchProvider: r.search_provider,
  keywords: r.keywords,
  queriesUsed: r.queries_used,
  resultsSeen: r.results_seen,
  excluded: r.excluded,
  facts: r.facts,
  userAgent: r.user_agent,
  error: r.error,
  log: r.log ?? [],
  startedAt: r.started_at,
  finishedAt: r.finished_at,
});

const fromMeta = (m: GapRunMeta) => ({
  id: m.id,
  status: m.status,
  source: m.source,
  search_provider: m.searchProvider,
  keywords: m.keywords,
  queries_used: m.queriesUsed,
  results_seen: m.resultsSeen,
  excluded: m.excluded,
  facts: m.facts,
  user_agent: m.userAgent,
  error: m.error,
  log: appendLog([], m.log ?? []),
  started_at: m.startedAt,
  finished_at: m.finishedAt,
});

export interface PageRow {
  url: string;
  host: string;
  search_title: string;
  keywords: string[];
  best_position: number;
  fetch_status: GapPage["fetchStatus"];
  http_status: number | null;
  final_url: string | null;
  title: string | null;
  page_type: GapPage["pageType"];
  word_count: number | null;
  competitors: string[];
  aeroleads_present: boolean;
  vendor_blog: boolean;
  /** Missing on tables from before migration 0008. */
  vendor_reason?: GapPage["vendorReason"];
  score: number | null;
  rank: number | null;
  error: string | null;
}

export const toPage = (r: PageRow): GapPage => ({
  url: r.url,
  host: r.host,
  searchTitle: r.search_title,
  keywords: r.keywords,
  bestPosition: r.best_position,
  fetchStatus: r.fetch_status,
  httpStatus: r.http_status,
  finalUrl: r.final_url,
  title: r.title,
  pageType: r.page_type,
  wordCount: r.word_count,
  competitors: r.competitors as Brand[],
  aeroleadsPresent: r.aeroleads_present,
  vendorBlog: r.vendor_blog,
  vendorReason: r.vendor_reason ?? (r.vendor_blog ? "lists own product" : null),
  score: r.score,
  rank: r.rank,
  error: r.error,
});

const fromPage = (runId: string, p: GapPage) => ({
  run_id: runId,
  url: p.url,
  host: p.host,
  search_title: p.searchTitle,
  keywords: p.keywords,
  best_position: p.bestPosition,
  fetch_status: p.fetchStatus,
  http_status: p.httpStatus,
  final_url: p.finalUrl,
  title: p.title,
  page_type: p.pageType,
  word_count: p.wordCount,
  competitors: p.competitors,
  aeroleads_present: p.aeroleadsPresent,
  vendor_blog: p.vendorBlog,
  vendor_reason: p.vendorReason,
  score: p.score,
  rank: p.rank,
  error: p.error,
});

export interface ContactRow {
  url: string;
  author: string | null;
  author_source: string | null;
  contact_url: string | null;
  write_for_us_url: string | null;
  pitch_subject: string | null;
  pitch_body: string | null;
  pitch_fact_ids: string[];
  pitch_model: string | null;
  pitch_status: GapPrivate["pitchStatus"];
  pitch_note: string | null;
}

export const toPrivate = (r: ContactRow): GapPrivate => ({
  url: r.url,
  author: r.author,
  authorSource: r.author_source,
  contactUrl: r.contact_url,
  writeForUsUrl: r.write_for_us_url,
  pitchSubject: r.pitch_subject,
  pitchBody: r.pitch_body,
  pitchFactIds: r.pitch_fact_ids ?? [],
  pitchModel: r.pitch_model,
  pitchStatus: r.pitch_status,
  pitchNote: r.pitch_note,
});

const fromPrivate = (runId: string, p: GapPrivate) => ({
  run_id: runId,
  url: p.url,
  author: p.author,
  author_source: p.authorSource,
  contact_url: p.contactUrl,
  write_for_us_url: p.writeForUsUrl,
  pitch_subject: p.pitchSubject,
  pitch_body: p.pitchBody,
  pitch_fact_ids: p.pitchFactIds,
  pitch_model: p.pitchModel,
  pitch_status: p.pitchStatus,
  pitch_note: p.pitchNote,
});

/* ------------------------------------------------------------------ */
/* Writes                                                               */
/* ------------------------------------------------------------------ */

/** The tables exist and have migration 0008's columns (run log, vendor reason). */
export async function assertTables() {
  const runs = await db().from("mention_gap_runs").select("id, log").limit(1);
  if (runs.error) fail("read mention_gap_runs", runs.error);
  const pages = await db().from("mention_gap_pages").select("id, vendor_reason").limit(1);
  if (pages.error) fail("read mention_gap_pages", pages.error);
}

/** Adds lines to a stored run's log. */
export async function appendRunLog(runId: string, lines: string[]) {
  if (!lines.length) return;
  const { data, error } = await db().from("mention_gap_runs").select("log").eq("id", runId).maybeSingle();
  if (error) fail("read the run log", error);
  const next = appendLog((data as { log?: string[] } | null)?.log, lines.map((l) => logLine(l)));
  const up = await db().from("mention_gap_runs").update({ log: next }).eq("id", runId);
  if (up.error) fail("save the run log", up.error);
}

async function insertAll(table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db().from(table).insert(rows.slice(i, i + 200), { defaultToNull: false });
    if (error) fail(`save ${table}`, error);
  }
}

export async function deleteRun(id: string) {
  const { error } = await db().from("mention_gap_runs").delete().eq("id", id);
  if (error) fail("delete the run", error);
}

/** Stores a finished run (CLI or --upload). A failed save removes the partial run. */
export async function saveRun(result: GapResult, privates: GapPrivate[]) {
  const { error } = await db().from("mention_gap_runs").insert(fromMeta({ ...result.meta, status: "fetching" }));
  if (error) fail("create the run", error);
  try {
    await insertAll("mention_gap_pages", result.pages.map((p) => fromPage(result.meta.id, p)));
    await insertAll("mention_gap_contacts", privates.map((p) => fromPrivate(result.meta.id, p)));
    const done = await db().from("mention_gap_runs").update({ status: "done", finished_at: result.meta.finishedAt ?? nowIso() }).eq("id", result.meta.id);
    if (done.error) fail("finish the run", done.error);
  } catch (err) {
    await deleteRun(result.meta.id);
    throw err;
  }
}

/* ------------------------------------------------------------------ */
/* Admin button: chunked                                                */
/* ------------------------------------------------------------------ */

export async function unfinishedRunId(): Promise<string | null> {
  const { data, error } = await db().from("mention_gap_runs").select("id").in("status", ["fetching", "pitching"]).order("started_at", { ascending: false }).limit(1);
  if (error) fail("read runs", error);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

/** Searches (at most 20 Serper queries) and stores the candidate pages. */
export async function startRun(): Promise<string> {
  await assertTables();
  const log: string[] = [];
  const keywords = await loadKeywords((m) => log.push(m));
  const meta = newMeta("admin", keywords);
  const hits = await runSearches(keywords, (m) => log.push(m));
  const { pages, excluded } = candidatesFrom(hits);
  log.push(`${hits.length} results → ${pages.length} pages to fetch, ${excluded.length} excluded`);
  await saveRun(
    { meta: { ...meta, queriesUsed: keywords.length, resultsSeen: hits.length, excluded, log: log.map((l) => logLine(l)) }, pages },
    pages.map((p) => emptyPrivate(p.url)),
  );
  const reopen = await db().from("mention_gap_runs").update({ status: "fetching", finished_at: null }).eq("id", meta.id);
  if (reopen.error) fail("start the run", reopen.error);
  return meta.id;
}

export interface GapProgress {
  runId: string;
  status: GapRunMeta["status"];
  pages: number;
  fetched: number;
  pitches: number;
  pitched: number;
}

async function progress(runId: string, status: GapRunMeta["status"]): Promise<GapProgress> {
  const [pages, pending, top, pitched] = await Promise.all([
    db().from("mention_gap_pages").select("id", { count: "exact", head: true }).eq("run_id", runId),
    db().from("mention_gap_pages").select("id", { count: "exact", head: true }).eq("run_id", runId).eq("fetch_status", "pending"),
    db().from("mention_gap_pages").select("id", { count: "exact", head: true }).eq("run_id", runId).not("rank", "is", null),
    db().from("mention_gap_contacts").select("id", { count: "exact", head: true }).eq("run_id", runId).neq("pitch_status", "none"),
  ]);
  for (const r of [pages, pending, top, pitched]) if (r.error) fail("count progress", r.error);
  return { runId, status, pages: pages.count ?? 0, fetched: (pages.count ?? 0) - (pending.count ?? 0), pitches: top.count ?? 0, pitched: pitched.count ?? 0 };
}

/** One chunk: fetch pending pages, then rank, then draft pitches, until the deadline. */
export async function processRun(runId: string, deadlineMs: number): Promise<GapProgress> {
  const started = Date.now();
  const deadline = started + deadlineMs;
  const { data: leased, error } = await db()
    .from("mention_gap_runs")
    .update({ lease_until: new Date(started + LEASE_MS).toISOString() })
    .eq("id", runId)
    .in("status", ["fetching", "pitching"])
    .or(`lease_until.is.null,lease_until.lt.${new Date(started).toISOString()}`)
    .select(RUN_COLUMNS);
  if (error) fail("lock the run", error);
  if (!leased?.length) {
    const { data, error: e } = await db().from("mention_gap_runs").select("status").eq("id", runId).maybeSingle();
    if (e) fail("read the run", e);
    if (!data) throw new Error("Run not found.");
    const status = (data as { status: GapRunMeta["status"] }).status;
    if (status === "done" || status === "error") return progress(runId, status);
    throw new GapBusyError();
  }
  const meta = toMeta(leased[0] as RunRow);
  const log: string[] = [];
  try {
    const robots = new RobotsCache();
    const toolKeys = await loadToolKeys((m) => log.push(m));
    if (meta.status === "fetching") {
      if (meta.facts.length === 0) {
        meta.facts = await loadFacts(robots, (m) => log.push(m));
        const f = await db().from("mention_gap_runs").update({ facts: meta.facts }).eq("id", runId);
        if (f.error) fail("save facts", f.error);
      }
      const { data: pending, error: pe } = await db().from("mention_gap_pages").select(PAGE_COLUMNS).eq("run_id", runId).eq("fetch_status", "pending").order("best_position").limit(60);
      if (pe) fail("load pending pages", pe);
      for (const row of (pending ?? []) as PageRow[]) {
        if (Date.now() > deadline) break;
        const { page, priv } = await checkCandidate(toPage(row), robots, toolKeys);
        log.push(`${page.fetchStatus} ${page.url}${page.error ? ` (${page.error})` : ""}`);
        const up = await db().from("mention_gap_pages").update(fromPage(runId, page)).eq("run_id", runId).eq("url", page.url);
        if (up.error) fail("save a page", up.error);
        const cp = await db().from("mention_gap_contacts").update(fromPrivate(runId, priv)).eq("run_id", runId).eq("url", page.url);
        if (cp.error) fail("save contact details", cp.error);
      }
      const p = await progress(runId, "fetching");
      if (p.fetched < p.pages) return p;
      // All fetched: rank once, then move to pitching.
      const { data: all, error: ae } = await db().from("mention_gap_pages").select(PAGE_COLUMNS).eq("run_id", runId);
      if (ae) fail("load pages", ae);
      const ranked = rankPages(((all ?? []) as PageRow[]).map(toPage));
      for (const pg of ranked) {
        const u = await db().from("mention_gap_pages").update({ score: pg.score, rank: pg.rank }).eq("run_id", runId).eq("url", pg.url);
        if (u.error) fail("save ranks", u.error);
      }
      const s = await db().from("mention_gap_runs").update({ status: "pitching" }).eq("id", runId);
      if (s.error) fail("start pitching", s.error);
      meta.status = "pitching";
    }

    const { data: top, error: te } = await db().from("mention_gap_pages").select(PAGE_COLUMNS).eq("run_id", runId).not("rank", "is", null).order("rank");
    if (te) fail("load top pages", te);
    const { data: contacts, error: ce } = await db().from("mention_gap_contacts").select(CONTACT_COLUMNS).eq("run_id", runId).in("url", ((top ?? []) as PageRow[]).map((r) => r.url));
    if (ce) fail("load contacts", ce);
    const privByUrl = new Map(((contacts ?? []) as ContactRow[]).map((c) => [c.url, toPrivate(c)]));
    const classifiers = await loadPitchModels();
    for (const row of (top ?? []) as PageRow[]) {
      const priv = privByUrl.get(row.url) ?? emptyPrivate(row.url);
      if (priv.pitchStatus !== "none") continue;
      if (Date.now() > deadline) return progress(runId, "pitching");
      const out = await draftPitch(toPage(row), priv, meta.facts, classifiers, deadline);
      if (out === "deferred") return progress(runId, "pitching");
      const final = out === "exhausted" ? { ...priv, pitchStatus: "skipped" as const, pitchNote: "Free model limits used up for today." } : out;
      log.push(`pitch #${row.rank} ${row.host}: ${final.pitchStatus}${final.pitchNote ? ` (${final.pitchNote})` : ""}`);
      const u = await db().from("mention_gap_contacts").update(fromPrivate(runId, final)).eq("run_id", runId).eq("url", row.url);
      if (u.error) fail("save a pitch", u.error);
    }
    const d = await db().from("mention_gap_runs").update({ status: "done", finished_at: nowIso() }).eq("id", runId);
    if (d.error) fail("finish the run", d.error);
    log.push("Run finished.");
    return progress(runId, "done");
  } catch (err) {
    log.push(`Chunk failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  } finally {
    await appendRunLog(runId, log).catch((e) => console.error("Couldn't save the run log:", e));
    await db().from("mention_gap_runs").update({ lease_until: null }).eq("id", runId);
  }
}

/** Admin-only details for a run (service role). Never call for visitors. */
export async function loadPrivates(runId: string): Promise<GapPrivate[]> {
  const { data, error } = await db().from("mention_gap_contacts").select(CONTACT_COLUMNS).eq("run_id", runId);
  if (error) fail("load contacts", error);
  return ((data ?? []) as ContactRow[]).map(toPrivate);
}

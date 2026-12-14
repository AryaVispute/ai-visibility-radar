/**
 * Supabase storage for the Community Radar (migration 0008). Writes and the
 * admin-only drafts table use the service role; public reads go through read.ts.
 */
import "server-only";
import { getServerClient } from "../../supabase/server";
import type { Brand } from "../../types";
import { appendLog, isMissingColumn, logLine } from "../run-log";
import { loadPitchModels } from "../mention-gaps/run";
import { draftReply, emptyDraft, loadFacts, newMeta, searchThreads } from "./run";
import type { CommunityResult, CommunityRunMeta, Thread, ThreadDraft } from "./types";

export class CommunityTablesMissingError extends Error {
  constructor() {
    super("The Community Radar tables don't exist yet. Run supabase/migrations/0008_community_radar.sql in the Supabase SQL Editor.");
  }
}
export class CommunityBusyError extends Error {
  constructor() {
    super("Another request is working on this run. Try again in a minute.");
  }
}

const db = () => getServerClient();
const LEASE_MS = 120_000;
const nowIso = () => new Date().toISOString();

export function fail(what: string, error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205" || isMissingColumn(error)) throw new CommunityTablesMissingError();
  throw new Error(`Couldn't ${what}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

/* ------------------------------------------------------------------ */
/* Mappers                                                              */
/* ------------------------------------------------------------------ */

export interface RunRow {
  id: string;
  status: CommunityRunMeta["status"];
  source: CommunityRunMeta["source"];
  search_provider: "serper";
  recency: string;
  queries: CommunityRunMeta["queries"];
  queries_used: number;
  results_seen: number;
  excluded: CommunityRunMeta["excluded"];
  facts: CommunityRunMeta["facts"];
  facts_from: string | null;
  log: string[] | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

export const toMeta = (r: RunRow): CommunityRunMeta => ({
  id: r.id,
  status: r.status,
  source: r.source,
  searchProvider: r.search_provider,
  recency: r.recency,
  queries: r.queries,
  queriesUsed: r.queries_used,
  resultsSeen: r.results_seen,
  excluded: r.excluded,
  facts: r.facts,
  factsFrom: r.facts_from,
  log: r.log ?? [],
  error: r.error,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
});

const fromMeta = (m: CommunityRunMeta) => ({
  id: m.id,
  status: m.status,
  source: m.source,
  search_provider: m.searchProvider,
  recency: m.recency,
  queries: m.queries,
  queries_used: m.queriesUsed,
  results_seen: m.resultsSeen,
  excluded: m.excluded,
  facts: m.facts,
  facts_from: m.factsFrom,
  log: appendLog([], m.log),
  error: m.error,
  started_at: m.startedAt,
  finished_at: m.finishedAt,
});

export interface ThreadRow {
  url: string;
  platform: Thread["platform"];
  community: string | null;
  title: string;
  snippet: string;
  posted_at: string | null;
  date_text: string | null;
  comments?: number | null;
  queries: string[];
  best_position: number;
  competitors: string[];
  aeroleads_named: boolean;
  intent: Thread["intent"];
  score: number;
  rank: number | null;
}

export const toThread = (r: ThreadRow): Thread => ({
  url: r.url,
  platform: r.platform,
  community: r.community,
  title: r.title,
  snippet: r.snippet,
  postedAt: r.posted_at,
  dateText: r.date_text ?? "",
  comments: r.comments ?? null,
  queries: r.queries,
  bestPosition: r.best_position,
  competitors: r.competitors as Brand[],
  aeroleadsNamed: r.aeroleads_named,
  intent: r.intent,
  score: r.score,
  rank: r.rank,
});

const fromThread = (runId: string, t: Thread) => ({
  run_id: runId,
  url: t.url,
  platform: t.platform,
  community: t.community,
  title: t.title,
  snippet: t.snippet,
  posted_at: t.postedAt,
  date_text: t.dateText,
  comments: t.comments,
  queries: t.queries,
  best_position: t.bestPosition,
  competitors: t.competitors,
  aeroleads_named: t.aeroleadsNamed,
  intent: t.intent,
  score: t.score,
  rank: t.rank,
});

export interface DraftRow {
  url: string;
  reply: string | null;
  fact_ids: string[] | null;
  mentions_aeroleads: boolean;
  model: string | null;
  status: ThreadDraft["status"];
  note: string | null;
}

export const toDraft = (r: DraftRow): ThreadDraft => ({
  url: r.url,
  reply: r.reply,
  factIds: r.fact_ids ?? [],
  mentionsAeroLeads: r.mentions_aeroleads,
  model: r.model,
  status: r.status,
  note: r.note,
});

const fromDraft = (runId: string, d: ThreadDraft) => ({
  run_id: runId,
  url: d.url,
  reply: d.reply,
  fact_ids: d.factIds,
  mentions_aeroleads: d.mentionsAeroLeads,
  model: d.model,
  status: d.status,
  note: d.note,
});

/* ------------------------------------------------------------------ */
/* Writes                                                               */
/* ------------------------------------------------------------------ */

export async function assertTables() {
  const { error } = await db().from("community_threads").select("id, comments").limit(1);
  if (error) fail("read community_threads", error);
}

async function insertAll(table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db().from(table).insert(rows.slice(i, i + 200), { defaultToNull: false });
    if (error) fail(`save ${table}`, error);
  }
}

export async function deleteRun(id: string) {
  const { error } = await db().from("community_runs").delete().eq("id", id);
  if (error) fail("delete the run", error);
}

/** Stores a run with its threads and drafts. A failed save removes the partial run. */
export async function saveRun(result: CommunityResult, drafts: ThreadDraft[], status: CommunityRunMeta["status"] = "done") {
  const { error } = await db().from("community_runs").insert({ ...fromMeta(result.meta), status: "searching" });
  if (error) fail("create the run", error);
  try {
    await insertAll("community_threads", result.threads.map((t) => fromThread(result.meta.id, t)));
    await insertAll("community_drafts", drafts.map((d) => fromDraft(result.meta.id, d)));
    const done = await db()
      .from("community_runs")
      .update({ status, finished_at: status === "done" ? (result.meta.finishedAt ?? nowIso()) : null })
      .eq("id", result.meta.id);
    if (done.error) fail("finish the run", done.error);
  } catch (err) {
    await deleteRun(result.meta.id);
    throw err;
  }
}

async function appendRunLog(runId: string, lines: string[]) {
  if (!lines.length) return;
  const { data, error } = await db().from("community_runs").select("log").eq("id", runId).maybeSingle();
  if (error) fail("read the run log", error);
  const up = await db().from("community_runs").update({ log: appendLog((data as { log?: string[] } | null)?.log, lines.map((l) => logLine(l))) }).eq("id", runId);
  if (up.error) fail("save the run log", up.error);
}

/* ------------------------------------------------------------------ */
/* Admin button: search, then draft in chunks                           */
/* ------------------------------------------------------------------ */

export async function unfinishedRunId(): Promise<string | null> {
  const { data, error } = await db().from("community_runs").select("id").eq("status", "drafting").order("started_at", { ascending: false }).limit(1);
  if (error) fail("read runs", error);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

/** Searches (at most 15 Serper queries), stores the threads, and leaves drafting to processRun. */
export async function startRun(): Promise<string> {
  await assertTables();
  const lines: string[] = [];
  const log = (m: string) => lines.push(m);
  const meta = newMeta("admin");
  const s = await searchThreads(meta, log);
  const { facts, from } = await loadFacts(log);
  const next: CommunityRunMeta = { ...meta, queriesUsed: s.queriesUsed, resultsSeen: s.resultsSeen, excluded: s.excluded, facts, factsFrom: from, log: lines.map((l) => logLine(l)) };
  await saveRun({ meta: next, threads: s.threads }, s.threads.map((t) => emptyDraft(t.url)), "drafting");
  return meta.id;
}

export interface CommunityProgress {
  runId: string;
  status: CommunityRunMeta["status"];
  threads: number;
  drafts: number;
  drafted: number;
}

async function progress(runId: string, status: CommunityRunMeta["status"]): Promise<CommunityProgress> {
  const [threads, top, drafted] = await Promise.all([
    db().from("community_threads").select("id", { count: "exact", head: true }).eq("run_id", runId),
    db().from("community_threads").select("id", { count: "exact", head: true }).eq("run_id", runId).not("rank", "is", null),
    db().from("community_drafts").select("id", { count: "exact", head: true }).eq("run_id", runId).neq("status", "none"),
  ]);
  for (const r of [threads, top, drafted]) if (r.error) fail("count progress", r.error);
  return { runId, status, threads: threads.count ?? 0, drafts: top.count ?? 0, drafted: drafted.count ?? 0 };
}

/** One chunk of drafting until the deadline. Leased, so two tabs can't draft the same run. */
export async function processRun(runId: string, deadlineMs: number): Promise<CommunityProgress> {
  const started = Date.now();
  const deadline = started + deadlineMs;
  const { data: leased, error } = await db()
    .from("community_runs")
    .update({ lease_until: new Date(started + LEASE_MS).toISOString() })
    .eq("id", runId)
    .eq("status", "drafting")
    .or(`lease_until.is.null,lease_until.lt.${new Date(started).toISOString()}`)
    .select("*");
  if (error) fail("lock the run", error);
  if (!leased?.length) {
    const { data, error: e } = await db().from("community_runs").select("status").eq("id", runId).maybeSingle();
    if (e) fail("read the run", e);
    if (!data) throw new Error("Run not found.");
    const status = (data as { status: CommunityRunMeta["status"] }).status;
    if (status === "done" || status === "error") return progress(runId, status);
    throw new CommunityBusyError();
  }
  const meta = toMeta(leased[0] as RunRow);
  const log: string[] = [];
  try {
    const { data: top, error: te } = await db().from("community_threads").select("*").eq("run_id", runId).not("rank", "is", null).order("rank");
    if (te) fail("load top threads", te);
    const { data: drafts, error: de } = await db().from("community_drafts").select("*").eq("run_id", runId);
    if (de) fail("load drafts", de);
    const byUrl = new Map(((drafts ?? []) as DraftRow[]).map((d) => [d.url, toDraft(d)]));
    const classifiers = await loadPitchModels();
    for (const row of (top ?? []) as ThreadRow[]) {
      if ((byUrl.get(row.url)?.status ?? "none") !== "none") continue;
      if (Date.now() > deadline) return progress(runId, "drafting");
      const out = await draftReply(toThread(row), meta.facts, classifiers, deadline);
      if (out === "deferred") return progress(runId, "drafting");
      const d = out === "exhausted" ? { ...emptyDraft(row.url), status: "skipped" as const, note: "Free model limits used up for today." } : out;
      log.push(`draft #${row.rank} ${row.community ?? row.platform}: ${d.status}${d.note ? ` (${d.note})` : ""}`);
      const u = await db().from("community_drafts").update(fromDraft(runId, d)).eq("run_id", runId).eq("url", row.url);
      if (u.error) fail("save a draft", u.error);
    }
    const d = await db().from("community_runs").update({ status: "done", finished_at: nowIso() }).eq("id", runId);
    if (d.error) fail("finish the run", d.error);
    log.push("Run finished.");
    return progress(runId, "done");
  } catch (err) {
    log.push(`Chunk failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  } finally {
    await appendRunLog(runId, log).catch((e) => console.error("Couldn't save the run log:", e));
    await db().from("community_runs").update({ lease_until: null }).eq("id", runId);
  }
}

/** Admin-only drafts for a run (service role). Never call for visitors. */
export async function loadDrafts(runId: string): Promise<ThreadDraft[]> {
  const { data, error } = await db().from("community_drafts").select("*").eq("run_id", runId);
  if (error) fail("load drafts", error);
  return ((data ?? []) as DraftRow[]).map(toDraft);
}

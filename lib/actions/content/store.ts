/**
 * Supabase storage for the Content Engine (migration 0009). Writes and the
 * admin-only drafts table use the service role; public reads go through read.ts.
 */
import "server-only";
import { getServerClient } from "../../supabase/server";
import type { Brand } from "../../types";
import { appendLog, isMissingColumn, logLine } from "../run-log";
import { loadFacts } from "../community/run";
import { loadPitchModels } from "../mention-gaps/run";
import { verifyDraft, qualityScore } from "./drafts";
import { collect, draftContent, emptyDraft, loadWeights, newMeta } from "./run";
import { DRAFT_FORMATS, type CalendarItem, type ContentDraft, type ContentResult, type ContentRunMeta, type DraftFormat, type Signal, type Topic, type TopicKind } from "./types";

export class ContentTablesMissingError extends Error {
  constructor() {
    super("The Content Engine tables don't exist yet. Run supabase/migrations/0009_content_engine.sql in the Supabase SQL Editor.");
  }
}
export class ContentBusyError extends Error {
  constructor() {
    super("Another request is working on this run. Try again in a minute.");
  }
}
/** A draft change that can't be made (unknown draft, wrong state, failed checks). Shown to the admin as is. */
export class DraftChangeError extends Error {}

const db = () => getServerClient();
const LEASE_MS = 120_000;
const nowIso = () => new Date().toISOString();

export function fail(what: string, error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205" || isMissingColumn(error)) throw new ContentTablesMissingError();
  throw new Error(`Couldn't ${what}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

/* ------------------------------------------------------------------ */
/* Mappers                                                              */
/* ------------------------------------------------------------------ */

export interface RunRow {
  id: string;
  status: ContentRunMeta["status"];
  source: ContentRunMeta["source"];
  keywords: string[];
  google_searches: number;
  youtube_searches: number;
  signals_seen: number;
  weights: ContentRunMeta["weights"];
  facts: ContentRunMeta["facts"];
  facts_from: string | null;
  log: string[] | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

export const toMeta = (r: RunRow): ContentRunMeta => ({
  id: r.id,
  status: r.status,
  source: r.source,
  keywords: r.keywords,
  googleSearches: r.google_searches,
  youtubeSearches: r.youtube_searches,
  signalsSeen: r.signals_seen,
  weights: r.weights,
  facts: r.facts,
  factsFrom: r.facts_from,
  log: r.log ?? [],
  error: r.error,
  startedAt: r.started_at,
  finishedAt: r.finished_at,
});

const fromMeta = (m: ContentRunMeta) => ({
  id: m.id,
  status: m.status,
  source: m.source,
  keywords: m.keywords,
  google_searches: m.googleSearches,
  youtube_searches: m.youtubeSearches,
  signals_seen: m.signalsSeen,
  weights: m.weights,
  facts: m.facts,
  facts_from: m.factsFrom,
  log: appendLog([], m.log),
  error: m.error,
  started_at: m.startedAt,
  finished_at: m.finishedAt,
});

export interface SignalRow {
  source: Signal["source"];
  text: string;
  url: string | null;
  keyword: string | null;
  published_at: string | null;
  metric: number | string | null;
  place: string | null;
  competitors: string[];
  aeroleads: boolean;
  topic_key: string | null;
}

export const toSignal = (r: SignalRow): Signal => ({
  source: r.source,
  text: r.text,
  url: r.url,
  keyword: r.keyword,
  publishedAt: r.published_at,
  metric: r.metric === null ? null : Number(r.metric),
  where: r.place,
  competitors: r.competitors as Brand[],
  aeroleads: r.aeroleads,
  topicKey: r.topic_key,
});

const fromSignal = (runId: string, s: Signal) => ({
  run_id: runId,
  source: s.source,
  text: s.text,
  url: s.url,
  keyword: s.keyword,
  published_at: s.publishedAt,
  metric: s.metric,
  place: s.where,
  competitors: s.competitors,
  aeroleads: s.aeroleads,
  topic_key: s.topicKey,
});

export interface TopicRow {
  key: string;
  kind: Topic["kind"];
  subject: string;
  label: string;
  signal_count: number;
  sources: Topic["sources"];
  competitors: string[];
  aeroleads_missing: boolean;
  newest: string | null;
  examples: string[];
  parts: Topic["parts"];
  base: number;
  weight: number | string;
  score: number;
  rank: number | null;
}

export const toTopic = (r: TopicRow): Topic => ({
  key: r.key,
  kind: r.kind,
  subject: r.subject,
  label: r.label,
  signalCount: r.signal_count,
  sources: r.sources,
  competitors: r.competitors as Brand[],
  aeroleadsMissing: r.aeroleads_missing,
  newest: r.newest,
  examples: r.examples,
  parts: r.parts,
  base: r.base,
  weight: Number(r.weight),
  score: r.score,
  rank: r.rank,
});

const fromTopic = (runId: string, t: Topic) => ({
  run_id: runId,
  key: t.key,
  kind: t.kind,
  subject: t.subject,
  label: t.label,
  signal_count: t.signalCount,
  sources: t.sources,
  competitors: t.competitors,
  aeroleads_missing: t.aeroleadsMissing,
  newest: t.newest,
  examples: t.examples,
  parts: t.parts,
  base: t.base,
  weight: t.weight,
  score: t.score,
  rank: t.rank,
});

export interface DraftRow {
  id: string;
  run_id: string;
  topic_key: string;
  topic_kind: TopicKind;
  topic_label: string;
  format: DraftFormat;
  fields: Record<string, string> | null;
  fact_ids: string[] | null;
  quality: number | null;
  quality_parts: ContentDraft["qualityParts"];
  model: string | null;
  status: ContentDraft["status"];
  note: string | null;
  review: ContentDraft["review"];
  edited: boolean;
  scheduled_for: string | null;
  published_at: string | null;
  published_url: string | null;
  views: number | null;
  clicks: number | null;
  signups: number | null;
}

export const toDraft = (r: DraftRow): ContentDraft => ({
  id: r.id,
  topicKey: r.topic_key,
  format: r.format,
  fields: r.fields ?? {},
  factIds: r.fact_ids ?? [],
  quality: r.quality,
  qualityParts: r.quality_parts,
  model: r.model,
  status: r.status,
  note: r.note,
  review: r.review,
  edited: r.edited,
  scheduledFor: r.scheduled_for,
  publishedAt: r.published_at,
  publishedUrl: r.published_url,
  views: r.views,
  clicks: r.clicks,
  signups: r.signups,
});

/** Draft content for insert/update. The id is the database's (local ids aren't stored). */
const draftContentCols = (d: ContentDraft) => ({
  fields: d.fields,
  fact_ids: d.factIds,
  quality: d.quality,
  quality_parts: d.qualityParts,
  model: d.model,
  status: d.status,
  note: d.note,
});

const fromDraft = (runId: string, d: ContentDraft, topic: Pick<Topic, "kind" | "label">) => ({
  run_id: runId,
  topic_key: d.topicKey,
  topic_kind: topic.kind,
  topic_label: topic.label,
  format: d.format,
  ...draftContentCols(d),
  review: d.review,
  edited: d.edited,
  scheduled_for: d.scheduledFor,
  published_at: d.publishedAt,
  published_url: d.publishedUrl,
  views: d.views,
  clicks: d.clicks,
  signups: d.signups,
});

/* ------------------------------------------------------------------ */
/* Writes                                                               */
/* ------------------------------------------------------------------ */

export async function assertTables() {
  const { error } = await db().from("content_drafts").select("id, topic_label, signups").limit(1);
  if (error) fail("read content_drafts", error);
}

async function insertAll(table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await db().from(table).insert(rows.slice(i, i + 200), { defaultToNull: false });
    if (error) fail(`save ${table}`, error);
  }
}

export async function deleteRun(id: string) {
  const { error } = await db().from("content_runs").delete().eq("id", id);
  if (error) fail("delete the run", error);
}

/** True when the run is stored and an admin has reviewed, scheduled or published any of its drafts. */
export async function runHasReviews(id: string): Promise<boolean> {
  const { count, error } = await db().from("content_drafts").select("id", { count: "exact", head: true }).eq("run_id", id).neq("review", "pending");
  if (error) fail("check reviews", error);
  return (count ?? 0) > 0;
}

/** Stores a run with its signals, topics and drafts. A failed save removes the partial run. */
export async function saveRun(result: ContentResult, drafts: ContentDraft[], status: ContentRunMeta["status"] = "done") {
  const { error } = await db().from("content_runs").insert({ ...fromMeta(result.meta), status: "searching" });
  if (error) fail("create the run", error);
  try {
    const byKey = new Map(result.topics.map((t) => [t.key, t]));
    await insertAll("content_signals", result.signals.map((s) => fromSignal(result.meta.id, s)));
    await insertAll("content_topics", result.topics.map((t) => fromTopic(result.meta.id, t)));
    await insertAll("content_drafts", drafts.filter((d) => byKey.has(d.topicKey)).map((d) => fromDraft(result.meta.id, d, byKey.get(d.topicKey)!)));
    const done = await db().from("content_runs").update({ status, finished_at: status === "done" ? (result.meta.finishedAt ?? nowIso()) : null }).eq("id", result.meta.id);
    if (done.error) fail("finish the run", done.error);
  } catch (err) {
    await deleteRun(result.meta.id);
    throw err;
  }
}

async function appendRunLog(runId: string, lines: string[]) {
  if (!lines.length) return;
  const { data, error } = await db().from("content_runs").select("log").eq("id", runId).maybeSingle();
  if (error) fail("read the run log", error);
  const up = await db().from("content_runs").update({ log: appendLog((data as { log?: string[] } | null)?.log, lines.map((l) => logLine(l))) }).eq("id", runId);
  if (up.error) fail("save the run log", up.error);
}

/* ------------------------------------------------------------------ */
/* Admin button: signals, then drafts in chunks                         */
/* ------------------------------------------------------------------ */

export async function unfinishedRunId(): Promise<string | null> {
  const { data, error } = await db().from("content_runs").select("id").eq("status", "drafting").order("started_at", { ascending: false }).limit(1);
  if (error) fail("read runs", error);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

/** Collects signals (≤12 Google + ≤6 YouTube searches), stores topics, and leaves drafting to processRun. */
export async function startRun(source: ContentRunMeta["source"] = "admin"): Promise<string> {
  await assertTables();
  const lines: string[] = [];
  const log = (m: string) => lines.push(m);
  const meta = newMeta(source, await loadWeights(log));
  const { signals, topics } = await collect(meta, log);
  const { facts, from } = await loadFacts(log);
  const next: ContentRunMeta = { ...meta, status: "drafting", facts, factsFrom: from, log: lines.map((l) => logLine(l)) };
  const drafts = topics.filter((t) => t.rank !== null).flatMap((t) => DRAFT_FORMATS.map((f) => emptyDraft(t.key, f)));
  await saveRun({ meta: next, signals, topics }, drafts, "drafting");
  return meta.id;
}

export interface ContentProgress {
  runId: string;
  status: ContentRunMeta["status"];
  topics: number;
  drafts: number;
  drafted: number;
}

async function progress(runId: string, status: ContentRunMeta["status"]): Promise<ContentProgress> {
  const [topics, drafts, drafted] = await Promise.all([
    db().from("content_topics").select("id", { count: "exact", head: true }).eq("run_id", runId),
    db().from("content_drafts").select("id", { count: "exact", head: true }).eq("run_id", runId),
    db().from("content_drafts").select("id", { count: "exact", head: true }).eq("run_id", runId).neq("status", "none"),
  ]);
  for (const r of [topics, drafts, drafted]) if (r.error) fail("count progress", r.error);
  return { runId, status, topics: topics.count ?? 0, drafts: drafts.count ?? 0, drafted: drafted.count ?? 0 };
}

/** One chunk of drafting until the deadline. Leased, so two tabs can't draft the same run. */
export async function processRun(runId: string, deadlineMs: number): Promise<ContentProgress> {
  const started = Date.now();
  const deadline = started + deadlineMs;
  const { data: leased, error } = await db()
    .from("content_runs")
    .update({ lease_until: new Date(started + LEASE_MS).toISOString() })
    .eq("id", runId)
    .eq("status", "drafting")
    .or(`lease_until.is.null,lease_until.lt.${new Date(started).toISOString()}`)
    .select("*");
  if (error) fail("lock the run", error);
  if (!leased?.length) {
    const { data, error: e } = await db().from("content_runs").select("status").eq("id", runId).maybeSingle();
    if (e) fail("read the run", e);
    if (!data) throw new Error("Run not found.");
    const status = (data as { status: ContentRunMeta["status"] }).status;
    if (status === "done" || status === "error") return progress(runId, status);
    throw new ContentBusyError();
  }
  const meta = toMeta(leased[0] as RunRow);
  const log: string[] = [];
  try {
    const { data: top, error: te } = await db().from("content_topics").select("*").eq("run_id", runId).not("rank", "is", null).order("rank");
    if (te) fail("load top topics", te);
    const topics = ((top ?? []) as TopicRow[]).map(toTopic);
    const { data: rows, error: de } = await db().from("content_drafts").select("*").eq("run_id", runId);
    if (de) fail("load drafts", de);
    const drafts = ((rows ?? []) as DraftRow[]).map(toDraft);
    const classifiers = await loadPitchModels();
    for (const t of topics) {
      for (const f of DRAFT_FORMATS) {
        const d = drafts.find((x) => x.topicKey === t.key && x.format === f);
        if (!d || d.status !== "none") continue;
        if (Date.now() > deadline) return progress(runId, "drafting");
        const out = await draftContent(t, f, meta.facts, classifiers, deadline, d);
        if (out === "deferred") return progress(runId, "drafting");
        const next = out === "exhausted" ? { ...d, status: "skipped" as const, note: "Free model limits used up for today." } : out;
        log.push(`draft #${t.rank} ${t.label} / ${f}: ${next.status}${next.status === "ok" ? ` (quality ${next.quality})` : next.note ? ` (${next.note})` : ""}`);
        const u = await db().from("content_drafts").update({ ...draftContentCols(next), updated_at: nowIso() }).eq("id", d.id);
        if (u.error) fail("save a draft", u.error);
      }
    }
    const d = await db().from("content_runs").update({ status: "done", finished_at: nowIso() }).eq("id", runId);
    if (d.error) fail("finish the run", d.error);
    log.push("Run finished.");
    return progress(runId, "done");
  } catch (err) {
    log.push(`Chunk failed: ${err instanceof Error ? err.message : String(err)}`);
    throw err;
  } finally {
    await appendRunLog(runId, log).catch((e) => console.error("Couldn't save the run log:", e));
    await db().from("content_runs").update({ lease_until: null }).eq("id", runId);
  }
}

/* ------------------------------------------------------------------ */
/* Admin reads and draft changes                                        */
/* ------------------------------------------------------------------ */

/** Admin-only drafts for a run (service role). Never call for visitors. */
export async function loadDrafts(runId: string): Promise<ContentDraft[]> {
  const { data, error } = await db().from("content_drafts").select("*").eq("run_id", runId);
  if (error) fail("load drafts", error);
  return ((data ?? []) as DraftRow[]).map(toDraft);
}

/** Admin only: approved and published drafts from every run (the calendar and the results). */
export async function loadCalendar(): Promise<CalendarItem[]> {
  const { data, error } = await db().from("content_drafts").select("*").in("review", ["approved", "published"]).order("scheduled_for", { ascending: true, nullsFirst: false }).limit(500);
  if (error) fail("load the calendar", error);
  return ((data ?? []) as DraftRow[]).map((r) => ({ draft: toDraft(r), topicLabel: r.topic_label, runId: r.run_id }));
}

async function loadDraftRow(id: string): Promise<DraftRow> {
  const { data, error } = await db().from("content_drafts").select("*").eq("id", id).maybeSingle();
  if (error) fail("load the draft", error);
  if (!data) throw new DraftChangeError("That draft doesn't exist any more. Reload the page.");
  return data as DraftRow;
}

async function patchDraft(id: string, patch: Record<string, unknown>) {
  const { error } = await db().from("content_drafts").update({ ...patch, updated_at: nowIso() }).eq("id", id);
  if (error) fail("update the draft", error);
}

export async function setReview(id: string, review: "pending" | "approved" | "rejected") {
  const row = await loadDraftRow(id);
  if (row.status !== "ok") throw new DraftChangeError("Only drafts that passed the checks can be reviewed. Edit it first.");
  if (row.review === "published") throw new DraftChangeError("This draft is already published.");
  await patchDraft(id, { review, ...(review !== "approved" ? { scheduled_for: null } : {}) });
}

/** Saves an admin edit after the same checks as model drafts; the quality score is recomputed. */
export async function editDraft(id: string, fields: Record<string, string>, factIds: string[]): Promise<{ quality: number }> {
  const row = await loadDraftRow(id);
  if (row.review === "published") throw new DraftChangeError("Published drafts can't be edited; their results stay tied to the text that went out.");
  const [{ data: run, error: re }, { data: topic, error: te }] = await Promise.all([
    db().from("content_runs").select("facts").eq("id", row.run_id).maybeSingle(),
    db().from("content_topics").select("*").eq("run_id", row.run_id).eq("key", row.topic_key).maybeSingle(),
  ]);
  if (re) fail("load the run", re);
  if (te) fail("load the topic", te);
  if (!run || !topic) throw new DraftChangeError("The draft's run or topic is missing.");
  const input = { topic: toTopic(topic as TopicRow), facts: (run as { facts: ContentRunMeta["facts"] }).facts };
  const reason = verifyDraft(row.format, fields, factIds, input);
  if (reason) throw new DraftChangeError(`Not saved: the draft ${reason}.`);
  const q = qualityScore(row.format, fields, factIds, input);
  await patchDraft(id, { fields, fact_ids: factIds, quality: q.score, quality_parts: q.parts, status: "ok", note: null, edited: true });
  return { quality: q.score };
}

export async function schedule(id: string, date: string | null) {
  const row = await loadDraftRow(id);
  if (row.review !== "approved") throw new DraftChangeError("Approve the draft before putting it on the calendar.");
  await patchDraft(id, { scheduled_for: date });
}

export async function markPublished(id: string, url: string, date: string) {
  const row = await loadDraftRow(id);
  if (row.review !== "approved" && row.review !== "published") throw new DraftChangeError("Only approved drafts can be marked as published.");
  await patchDraft(id, { review: "published", published_url: url, published_at: date });
}

export async function saveResults(id: string, r: { views: number; clicks: number; signups: number }) {
  const row = await loadDraftRow(id);
  if (row.review !== "published") throw new DraftChangeError("Mark the draft as published before entering results.");
  if (r.clicks > r.views && r.views > 0) throw new DraftChangeError("Clicks can't be more than views.");
  if (r.signups > r.clicks && r.clicks > 0) throw new DraftChangeError("Signups can't be more than clicks.");
  await patchDraft(id, { views: r.views, clicks: r.clicks, signups: r.signups });
}

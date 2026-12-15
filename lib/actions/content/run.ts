/**
 * Content Engine pipeline: signals (≤12 Serper searches with "People also ask"
 * and related searches, ≤6 YouTube searches + 1 stats call, the latest Community
 * Radar threads, the radar's gap questions) → topics → scores × learned weights →
 * drafts for the top 5 topics in 4 formats, by free models. Nothing is posted.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { callModel, nextClassifier } from "../../analysis/llm-classify";
import { parseModelJson } from "../../analysis/schema";
import { dataSourceName } from "../../config";
import { freshSnapshot } from "../../data/supabase";
import { buildGapList } from "../../data/views";
import { getServerClient } from "../../supabase/server";
import { loadFacts } from "../community/run";
import { toThread, type ThreadRow } from "../community/store";
import type { CommunityResult, Thread } from "../community/types";
import { loadPitchModels } from "../mention-gaps/run";
import { searchUsWithBoxes } from "../mention-gaps/serper";
import type { AeroFact } from "../mention-gaps/types";
import { RunLog } from "../run-log";
import { DRAFT_MAX_TOKENS, draftPrompt, draftSchema, normalizeFields, qualityScore, verifyDraft, type DraftInput } from "./drafts";
import { collectSignals, communitySignals, gapSignals, GOOGLE_KEYWORDS, googleSignals, YOUTUBE_KEYWORDS, youtubeSignals } from "./signals";
import { buildTopics } from "./topics";
import { DRAFT_FORMATS, type ContentDraft, type ContentResult, type ContentRunMeta, type DraftFormat, type Signal, type Topic, type TopicKind, type Weights } from "./types";
import { learnWeights, neutralWeights, resultRows } from "./weights";
import { addViews, MAX_YOUTUBE_SEARCHES, searchVideos, YouTubeLimitError, type Video } from "./youtube";

const nowIso = () => new Date().toISOString();

export function newMeta(source: ContentRunMeta["source"], weights: Weights): ContentRunMeta {
  return {
    id: randomUUID(),
    status: "searching",
    source,
    startedAt: nowIso(),
    finishedAt: null,
    keywords: GOOGLE_KEYWORDS,
    googleSearches: 0,
    youtubeSearches: 0,
    signalsSeen: 0,
    weights,
    facts: [],
    factsFrom: null,
    log: [],
    error: null,
  };
}

export const localDraftId = (topicKey: string, format: DraftFormat) => `${topicKey}|${format}`;

export function emptyDraft(topicKey: string, format: DraftFormat, id = localDraftId(topicKey, format)): ContentDraft {
  return {
    id,
    topicKey,
    format,
    fields: {},
    factIds: [],
    quality: null,
    qualityParts: null,
    model: null,
    status: "none",
    note: null,
    review: "pending",
    edited: false,
    scheduledFor: null,
    publishedAt: null,
    publishedUrl: null,
    views: null,
    clicks: null,
    signups: null,
  };
}

/* ------------------------------------------------------------------ */
/* Inputs from the other modules (no new fetching)                      */
/* ------------------------------------------------------------------ */

/** Threads of the latest Community Radar run: Supabase, else its committed snapshot. */
export async function loadCommunityThreads(log: (m: string) => void): Promise<Thread[]> {
  if (dataSourceName() === "supabase") {
    const db = getServerClient();
    const { data: runs, error } = await db.from("community_runs").select("id").eq("status", "done").order("finished_at", { ascending: false }).limit(1);
    const id = (runs?.[0] as { id: string } | undefined)?.id;
    if (!error && id) {
      const { data, error: e } = await db.from("community_threads").select("*").eq("run_id", id).limit(1000);
      if (!e && data) {
        log(`Community threads: ${data.length}, from Community run ${id} (Supabase)`);
        return (data as ThreadRow[]).map(toThread);
      }
    }
  }
  try {
    const snap = JSON.parse(await readFile(path.join(process.cwd(), "content/community/latest.json"), "utf8")) as CommunityResult;
    log(`Community threads: ${snap.threads.length}, from Community run ${snap.meta.id} (snapshot)`);
    return snap.threads;
  } catch {
    log("No Community Radar run found: no thread signals.");
    return [];
  }
}

/** The radar's gap questions (latest run), uncached. Empty when DATA_SOURCE isn't supabase. */
export async function loadGapQuestions(log: (m: string) => void): Promise<string[]> {
  if (dataSourceName() !== "supabase") {
    log("DATA_SOURCE isn't supabase: no radar gap questions.");
    return [];
  }
  try {
    const list = buildGapList(await freshSnapshot(), {}) ?? [];
    const qs = list.filter((g) => g.gapResponses.length > 0).map((g) => g.prompt.text);
    log(`Radar gap questions (latest run): ${qs.length}`);
    return qs;
  } catch (err) {
    log(`Radar gap questions unavailable: ${err instanceof Error ? err.message : err}`);
    return [];
  }
}

/** Learned weights from every published draft with results (all runs). Neutral before migration 0009. */
export async function loadWeights(log: (m: string) => void): Promise<Weights> {
  if (dataSourceName() !== "supabase") return neutralWeights();
  const { data, error } = await getServerClient().from("content_drafts").select("format, topic_kind, review, views, clicks, signups").eq("review", "published");
  if (error) {
    log(`Learned weights: none yet (${error.code === "42P01" || error.code === "PGRST205" ? "migration 0009 not run" : error.message}); all weights are 1.`);
    return neutralWeights();
  }
  const rows = resultRows(((data ?? []) as { format: DraftFormat; topic_kind: TopicKind; review: ContentDraft["review"]; views: number | null; clicks: number | null; signups: number | null }[]).map((d) => ({ ...d, kind: d.topic_kind })));
  const w = learnWeights(rows);
  const moved = [...w.kinds, ...w.formats].filter((x) => x.weight !== 1).map((x) => `${x.key} ${x.weight}`);
  log(`Learned weights from ${rows.length} published result(s): ${moved.length ? moved.join(", ") : "all 1"}`);
  return w;
}

/* ------------------------------------------------------------------ */
/* Signals and topics                                                   */
/* ------------------------------------------------------------------ */

export async function collect(meta: ContentRunMeta, log: (m: string) => void): Promise<{ signals: Signal[]; topics: Topic[] }> {
  const now = new Date();
  const raw: Parameters<typeof collectSignals>[0] = [];
  for (const k of GOOGLE_KEYWORDS) {
    const boxes = await searchUsWithBoxes(k);
    meta.googleSearches++;
    log(`  google "${k}" → ${boxes.peopleAlsoAsk.length} questions, ${boxes.relatedSearches.length} related searches`);
    raw.push(...googleSignals(k, boxes));
  }
  let videos: Video[] = [];
  try {
    for (const k of YOUTUBE_KEYWORDS.slice(0, MAX_YOUTUBE_SEARCHES)) {
      const found = await searchVideos(k, now);
      meta.youtubeSearches++;
      log(`  youtube "${k}" (US, past 180 days) → ${found.length} videos`);
      videos.push(...found);
    }
    videos = await addViews(videos);
  } catch (err) {
    if (!(err instanceof YouTubeLimitError)) throw err;
    log(`YouTube stopped: ${err.message} The run continues with the videos found so far.`);
  }
  raw.push(...youtubeSignals(videos));
  raw.push(...communitySignals(await loadCommunityThreads(log)));
  raw.push(...gapSignals(await loadGapQuestions(log)));
  const { signals, seen } = collectSignals(raw);
  meta.signalsSeen = seen;
  const topics = buildTopics(signals, meta.weights, now);
  log(`${seen} signals → ${signals.length} on-topic → ${topics.length} topics (2+ signals each); top: ${topics.filter((t) => t.rank).map((t) => `${t.label} ${t.score}`).join(" | ")}`);
  return { signals, topics };
}

/* ------------------------------------------------------------------ */
/* Drafts                                                               */
/* ------------------------------------------------------------------ */

type Classifiers = Awaited<ReturnType<typeof loadPitchModels>>;

/** One draft, one retry if it fails the checks. */
export async function draftContent(topic: Topic, format: DraftFormat, facts: AeroFact[], classifiers: Classifiers, deadline: number, base = emptyDraft(topic.key, format)): Promise<ContentDraft | "deferred" | "exhausted"> {
  if (!facts.length) return { ...base, status: "skipped", note: "No AeroLeads facts available. Run the Mention Gap Finder first." };
  const input: DraftInput = { topic, facts };
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = nextClassifier(classifiers);
    if (!c) return "exhausted";
    const prompt = draftPrompt(format, input) + (attempt ? `\n\nYour previous draft was rejected: ${note}. Fix that and reply with only the JSON object.` : "");
    const res = await callModel(c, prompt, deadline, { runId: null, purpose: "insight", maxOutputTokens: DRAFT_MAX_TOKENS });
    if (res.kind === "deferred") return "deferred";
    if (res.kind === "no_budget" || res.kind === "daily") continue;
    if (res.kind === "error") {
      note = res.message.slice(0, 120);
      continue;
    }
    const parsed = parseModelJson(res.text, draftSchema(format));
    if (!parsed.ok) {
      note = parsed.reason;
      continue;
    }
    const { fact_ids, ...raw } = parsed.value as Record<string, unknown> & { fact_ids: string[] };
    const fields = normalizeFields(format, raw);
    const reason = verifyDraft(format, fields, fact_ids, input);
    if (!reason) {
      const q = qualityScore(format, fields, fact_ids, input);
      return { ...base, fields, factIds: fact_ids, quality: q.score, qualityParts: q.parts, model: c.model.displayName, status: "ok", note: null };
    }
    note = reason;
  }
  return { ...base, status: "rejected", note: `Draft rejected twice: ${note}.` };
}

const skipped = (d: ContentDraft, out: "deferred" | "exhausted"): ContentDraft => ({ ...d, status: "skipped", note: out === "exhausted" ? "Free model limits used up for today." : "Ran out of time." });

/** Drafts every top topic × format that has no passing draft yet, in rank order. */
export async function draftAll(topics: Topic[], facts: AeroFact[], drafts: Map<string, ContentDraft>, log: (m: string) => void, deadline: number) {
  const classifiers = await loadPitchModels();
  for (const t of topics.filter((x) => x.rank !== null).sort((a, b) => a.rank! - b.rank!)) {
    for (const f of DRAFT_FORMATS) {
      const id = localDraftId(t.key, f);
      if (drafts.get(id)?.status === "ok") continue;
      const out = await draftContent(t, f, facts, classifiers, deadline, drafts.get(id) ?? emptyDraft(t.key, f));
      const d = out === "deferred" || out === "exhausted" ? skipped(drafts.get(id) ?? emptyDraft(t.key, f), out) : out;
      drafts.set(id, d);
      log(`  draft #${t.rank} ${t.label} / ${f}: ${d.status}${d.status === "ok" ? ` (quality ${d.quality})` : d.note ? ` (${d.note})` : ""}`);
    }
  }
}

/** The whole run in memory (CLI). Saving is the caller's job. */
export async function runInMemory(print: (m: string) => void = () => {}, source: ContentRunMeta["source"] = "cli") {
  const runLog = new RunLog(print);
  const log = runLog.add;
  const weights = await loadWeights(log);
  const meta = newMeta(source, weights);
  log(`Signals: ${GOOGLE_KEYWORDS.length} Google searches (US, People also ask + related), ${MAX_YOUTUBE_SEARCHES} YouTube searches, Community threads, radar gap questions`);
  const { signals, topics } = await collect(meta, log);
  meta.status = "drafting";
  const { facts, from } = await loadFacts(log);
  meta.facts = facts;
  meta.factsFrom = from;
  const drafts = new Map<string, ContentDraft>();
  for (const t of topics.filter((x) => x.rank !== null)) for (const f of DRAFT_FORMATS) drafts.set(localDraftId(t.key, f), emptyDraft(t.key, f));
  await draftAll(topics, facts, drafts, log, Date.now() + 40 * 60_000);
  meta.status = "done";
  meta.finishedAt = nowIso();
  log("Run finished.");
  meta.log = runLog.stored();
  const result: ContentResult = { meta, signals, topics };
  return { result, drafts: [...drafts.values()] };
}

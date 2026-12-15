/**
 * Reads the latest Content Engine run. Public data (signals, topics, scores,
 * weights) comes from Supabase, else the committed snapshot. Drafts, the
 * calendar and results are admin only: the drafts table via the service role,
 * else the git-ignored local file the CLI writes. Callers must check isAdmin()
 * before getContentDrafts / getContentCalendar.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import snapshot from "../../../content/content-engine/latest.json";
import { dataSourceName } from "../../config";
import { DATA_TAG } from "../../data/supabase";
import { getPublicClient } from "../../supabase/public";
import { loadCalendar, loadDrafts, toMeta, toSignal, toTopic, type RunRow, type SignalRow, type TopicRow } from "./store";
import type { CalendarItem, ContentDraft, ContentResult } from "./types";

export const PRIVATE_FILE = path.join(process.cwd(), ".private/content-latest.json");
export const SNAPSHOT_FILE = path.join(process.cwd(), "content/content-engine/latest.json");
const SNAPSHOT = snapshot as unknown as ContentResult;

export interface LoadedContent {
  result: ContentResult;
  from: "supabase" | "snapshot";
  note: string | null;
}

export async function getContent(): Promise<LoadedContent> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(DATA_TAG);
  if (dataSourceName() !== "supabase") return { result: SNAPSHOT, from: "snapshot", note: null };
  const pub = getPublicClient();
  const { data, error } = await pub.from("content_runs").select("*").eq("status", "done").order("finished_at", { ascending: false }).limit(1);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { result: SNAPSHOT, from: "snapshot", note: "Migration 0009 hasn't been run yet, so this is the committed snapshot." };
    throw new Error(`Couldn't load content runs: ${error.message}`);
  }
  const row = data?.[0] as RunRow | undefined;
  if (!row) return { result: SNAPSHOT, from: "snapshot", note: "No run is stored in Supabase yet, so this is the committed snapshot." };
  const [signals, topics] = await Promise.all([
    pub.from("content_signals").select("*").eq("run_id", row.id).limit(2000),
    pub.from("content_topics").select("*").eq("run_id", row.id).order("score", { ascending: false }).limit(500),
  ]);
  if (signals.error) throw new Error(`Couldn't load content signals: ${signals.error.message}`);
  if (topics.error) throw new Error(`Couldn't load content topics: ${topics.error.message}`);
  return {
    result: { meta: toMeta(row), signals: ((signals.data ?? []) as SignalRow[]).map(toSignal), topics: ((topics.data ?? []) as TopicRow[]).map(toTopic) },
    from: "supabase",
    note: null,
  };
}

/** Admin only. Not cached, so drafts never land in a shared cache entry. */
export async function getContentDrafts(runId: string, from: LoadedContent["from"]): Promise<{ drafts: ContentDraft[]; source: "supabase" | "local file" } | null> {
  if (from === "supabase") return { drafts: await loadDrafts(runId), source: "supabase" };
  try {
    const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; drafts: ContentDraft[] };
    return local.runId === runId ? { drafts: local.drafts, source: "local file" } : null;
  } catch {
    return null;
  }
}

/** Admin only: approved and published drafts across runs. Empty before the tables exist. */
export async function getContentCalendar(from: LoadedContent["from"]): Promise<CalendarItem[] | null> {
  if (from !== "supabase") return null;
  return loadCalendar();
}

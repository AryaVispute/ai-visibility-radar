/**
 * Reads the latest Community Radar run. Public data (threads from Google's
 * results) comes from Supabase, else the committed snapshot. Reply drafts are
 * admin only: the drafts table via the service role, else the git-ignored local
 * file the CLI writes. Callers must check isAdmin() before getCommunityDrafts.
 */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import snapshot from "../../../content/community/latest.json";
import { dataSourceName } from "../../config";
import { DATA_TAG } from "../../data/supabase";
import { getPublicClient } from "../../supabase/public";
import { loadDrafts, toMeta, toThread, type RunRow, type ThreadRow } from "./store";
import type { CommunityResult, ThreadDraft } from "./types";

export const PRIVATE_FILE = path.join(process.cwd(), ".private/community-latest.json");
const SNAPSHOT = snapshot as unknown as CommunityResult;

export interface LoadedCommunity {
  result: CommunityResult;
  from: "supabase" | "snapshot";
  note: string | null;
}

export async function getCommunity(): Promise<LoadedCommunity> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(DATA_TAG);
  if (dataSourceName() !== "supabase") return { result: SNAPSHOT, from: "snapshot", note: null };
  const pub = getPublicClient();
  const { data, error } = await pub.from("community_runs").select("*").eq("status", "done").order("finished_at", { ascending: false }).limit(1);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { result: SNAPSHOT, from: "snapshot", note: "Migration 0008 hasn't been run yet, so this is the committed snapshot." };
    throw new Error(`Couldn't load community runs: ${error.message}`);
  }
  const row = data?.[0] as RunRow | undefined;
  if (!row) return { result: SNAPSHOT, from: "snapshot", note: "No run is stored in Supabase yet, so this is the committed snapshot." };
  const { data: threads, error: e } = await pub.from("community_threads").select("*").eq("run_id", row.id).order("best_position").limit(1000);
  if (e) throw new Error(`Couldn't load community threads: ${e.message}`);
  return { result: { meta: toMeta(row), threads: ((threads ?? []) as ThreadRow[]).map(toThread) }, from: "supabase", note: null };
}

/** Admin only. Not cached, so drafts never land in a shared cache entry. */
export async function getCommunityDrafts(runId: string, from: LoadedCommunity["from"]): Promise<{ drafts: ThreadDraft[]; source: "supabase" | "local file" } | null> {
  if (from === "supabase") return { drafts: await loadDrafts(runId), source: "supabase" };
  try {
    const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; drafts: ThreadDraft[] };
    return local.runId === runId ? { drafts: local.drafts, source: "local file" } : null;
  } catch {
    return null;
  }
}

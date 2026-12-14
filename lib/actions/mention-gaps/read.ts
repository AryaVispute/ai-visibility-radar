/**
 * Reads the latest Mention Gap Finder run. Public data (pages, counts) comes
 * from Supabase, else the committed snapshot. Admin-only data (authors,
 * contact links, drafts) comes from the contacts table with the service role,
 * else the git-ignored local file the CLI writes. Callers must check isAdmin().
 */
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife, cacheTag } from "next/cache";
import snapshot from "../../../content/mention-gaps/latest.json";
import { dataSourceName } from "../../config";
import { DATA_TAG } from "../../data/supabase";
import { getPublicClient } from "../../supabase/public";
import { loadPrivates, toMeta, toPage, type PageRow, type RunRow } from "./store";
import type { GapPrivate, GapResult } from "./types";

export const PRIVATE_FILE = path.join(process.cwd(), ".private/mention-gaps-latest.json");
const SNAPSHOT = snapshot as unknown as GapResult;

export interface LoadedGaps {
  result: GapResult;
  from: "supabase" | "snapshot";
  note: string | null;
}

// select("*") so pages keep loading on tables from before migration 0008 (no log or vendor_reason yet).
export async function getMentionGaps(): Promise<LoadedGaps> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(DATA_TAG);
  if (dataSourceName() !== "supabase") return { result: SNAPSHOT, from: "snapshot", note: null };
  const pub = getPublicClient();
  const { data, error } = await pub.from("mention_gap_runs").select("*").eq("status", "done").order("finished_at", { ascending: false }).limit(1);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return { result: SNAPSHOT, from: "snapshot", note: "Migration 0007 hasn't been run yet, so this is the committed snapshot." };
    throw new Error(`Couldn't load mention gap runs: ${error.message}`);
  }
  const row = data?.[0] as RunRow | undefined;
  if (!row) return { result: SNAPSHOT, from: "snapshot", note: "No run is stored in Supabase yet, so this is the committed snapshot." };
  const { data: pages, error: e } = await pub.from("mention_gap_pages").select("*").eq("run_id", row.id).order("best_position").limit(1000);
  if (e) throw new Error(`Couldn't load mention gap pages: ${e.message}`);
  return { result: { meta: toMeta(row), pages: ((pages ?? []) as PageRow[]).map(toPage) }, from: "supabase", note: null };
}

/** Admin only. Not cached, so it never lands in a shared cache entry. */
export async function getGapPrivates(runId: string, from: LoadedGaps["from"]): Promise<{ privates: GapPrivate[]; source: "supabase" | "local file" } | null> {
  if (from === "supabase") return { privates: await loadPrivates(runId), source: "supabase" };
  try {
    const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; privates: GapPrivate[] };
    return local.runId === runId ? { privates: local.privates, source: "local file" } : null;
  } catch {
    return null;
  }
}

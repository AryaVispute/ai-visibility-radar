/**
 * Reads the latest finished audit. Supabase first (DATA_SOURCE=supabase and
 * migration 0006 run); otherwise the snapshot the CLI committed in
 * content/index-audit/latest.json. Both are real crawl results, never demo data.
 */
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import snapshot from "../../../content/index-audit/latest.json";
import { dataSourceName } from "../../config";
import { DATA_TAG } from "../../data/supabase";
import { getPublicClient } from "../../supabase/public";
import { AUDIT_COLUMNS, PAGE_COLUMNS, toMeta, toPage, type AuditRow, type PageRow } from "./store";
import type { AuditResult } from "./types";

export interface LoadedAudit {
  result: AuditResult;
  from: "supabase" | "snapshot";
  /** Why the snapshot is shown, when it is. */
  note: string | null;
}

const SNAPSHOT = snapshot as unknown as AuditResult;

async function fromSupabase(): Promise<AuditResult | "missing-table" | null> {
  const db = getPublicClient();
  const { data, error } = await db.from("index_audits").select(AUDIT_COLUMNS).eq("status", "done").order("finished_at", { ascending: false }).limit(1);
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") return "missing-table";
    throw new Error(`Couldn't load index audits from Supabase: ${error.message}`);
  }
  const row = data?.[0] as AuditRow | undefined;
  if (!row) return null;
  const pages: PageRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data: rows, error: e } = await db.from("index_audit_urls").select(PAGE_COLUMNS).eq("audit_id", row.id).not("sample_rank", "is", null).order("sample_rank").range(from, from + 999);
    if (e) throw new Error(`Couldn't load audit pages from Supabase: ${e.message}`);
    pages.push(...((rows ?? []) as PageRow[]));
    if (!rows || rows.length < 1000) break;
  }
  return { meta: toMeta(row), pages: pages.map(toPage) };
}

export async function getIndexAudit(): Promise<LoadedAudit> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  cacheTag(DATA_TAG);
  if (dataSourceName() !== "supabase") return { result: SNAPSHOT, from: "snapshot", note: null };
  const db = await fromSupabase();
  if (db === "missing-table") return { result: SNAPSHOT, from: "snapshot", note: "Migration 0006 hasn't been run yet, so this is the committed snapshot." };
  if (db === null) return { result: SNAPSHOT, from: "snapshot", note: "No audit is stored in Supabase yet, so this is the committed snapshot." };
  return { result: db, from: "supabase", note: null };
}

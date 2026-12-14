/**
 * Supabase storage for the Index Health Audit (migration 0006). Writes use the
 * service role client; the page reads through read.ts with the anon client.
 * The one place index_audit rows (snake_case) map to domain types (camelCase).
 */
import "server-only";
import { getServerClient } from "../../supabase/server";
import { prepareAudit, startChunk, type Prepared } from "./audit";
import { checkPage } from "./check";
import { setHostGap } from "./fetcher";
import { auditPages, buildReport } from "./issues";
import { parseRobots } from "./robots";
import type { AuditMeta, AuditResult, AuditedPage, PageCheck, PoolUrl } from "./types";
import { appendLog, isMissingColumn, logLine } from "../run-log";

export class AuditTablesMissingError extends Error {
  constructor() {
    super("The index audit tables don't exist yet. Run supabase/migrations/0006_index_audit.sql in the Supabase SQL Editor.");
  }
}
export class AuditBusyError extends Error {
  constructor() {
    super("Another request is checking pages for this audit. Try again in a minute.");
  }
}

const LEASE_MS = 120_000;
const nowIso = () => new Date().toISOString();

function fail(what: string, error: { message: string; code?: string }): never {
  if (error.code === "42P01" || error.code === "PGRST205") throw new AuditTablesMissingError();
  throw new Error(`Couldn't ${what}: ${error.message}${error.code ? ` (${error.code})` : ""}`);
}

/* ------------------------------------------------------------------ */
/* Mappers                                                              */
/* ------------------------------------------------------------------ */

export interface AuditRow {
  id: string;
  site: string;
  sitemap_url: string;
  user_agent: string;
  status: AuditMeta["status"];
  source: AuditMeta["source"];
  sample_target: number;
  robots: AuditMeta["robots"] & { text?: string | null };
  sections: AuditMeta["sections"];
  error: string | null;
  /** Missing on tables from before migration 0008. */
  log?: string[] | null;
  started_at: string;
  finished_at: string | null;
}

export const AUDIT_COLUMNS = "id, site, sitemap_url, user_agent, status, source, sample_target, robots, sections, error, started_at, finished_at";
export const PAGE_COLUMNS =
  "url, section, sample_rank, check_status, http_status, redirect_chain, final_url, response_ms, x_robots_tag, meta_robots, noindex, canonical, canonical_kind, title, meta_description, h1, h1_count, word_count, internal_links, issues, similar_url, similarity, error, checked_at";

export function toMeta(r: AuditRow): AuditMeta {
  const robots = r.robots;
  return {
    id: r.id,
    site: r.site,
    sitemapUrl: r.sitemap_url,
    userAgent: r.user_agent,
    status: r.status,
    source: r.source,
    sampleTarget: r.sample_target,
    robots,
    sections: r.sections,
    error: r.error,
    log: r.log ?? undefined,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  };
}

export interface PageRow {
  url: string;
  section: string;
  sample_rank: number;
  check_status: PageCheck["status"];
  http_status: number | null;
  redirect_chain: PageCheck["redirectChain"];
  final_url: string | null;
  response_ms: number | null;
  x_robots_tag: string | null;
  meta_robots: string | null;
  noindex: boolean;
  canonical: string | null;
  canonical_kind: PageCheck["canonicalKind"];
  title: string | null;
  meta_description: string | null;
  h1: string | null;
  h1_count: number | null;
  word_count: number | null;
  internal_links: number | null;
  fingerprint?: number[] | null;
  issues: AuditedPage["issues"];
  similar_url: string | null;
  similarity: number | null;
  error: string | null;
  checked_at: string | null;
}

export function toPage(r: PageRow): AuditedPage {
  return {
    url: r.url,
    section: r.section,
    sampleRank: r.sample_rank,
    status: r.check_status,
    httpStatus: r.http_status,
    redirectChain: r.redirect_chain ?? [],
    finalUrl: r.final_url,
    responseMs: r.response_ms,
    xRobotsTag: r.x_robots_tag,
    metaRobots: r.meta_robots,
    noindex: r.noindex,
    canonical: r.canonical,
    canonicalKind: r.canonical_kind,
    title: r.title,
    metaDescription: r.meta_description,
    h1: r.h1,
    h1Count: r.h1_count,
    wordCount: r.word_count,
    internalLinks: r.internal_links,
    issues: r.issues ?? [],
    similarUrl: r.similar_url,
    similarity: r.similarity,
    error: r.error,
    checkedAt: r.checked_at,
  };
}

function checkColumns(c: PageCheck) {
  return {
    check_status: c.status,
    http_status: c.httpStatus,
    redirect_chain: c.redirectChain,
    final_url: c.finalUrl,
    response_ms: c.responseMs,
    x_robots_tag: c.xRobotsTag,
    meta_robots: c.metaRobots,
    noindex: c.noindex,
    canonical: c.canonical,
    canonical_kind: c.canonicalKind,
    title: c.title,
    meta_description: c.metaDescription,
    h1: c.h1,
    h1_count: c.h1Count,
    word_count: c.wordCount,
    internal_links: c.internalLinks,
    fingerprint: c.fingerprint,
    error: c.error,
    checked_at: c.checkedAt,
  };
}

function rowToCheck(r: PageRow): PageCheck & { sampleRank: number } {
  const p = toPage(r);
  return {
    url: p.url, section: p.section, sampleRank: p.sampleRank, status: p.status, httpStatus: p.httpStatus, redirectChain: p.redirectChain,
    finalUrl: p.finalUrl, responseMs: p.responseMs, xRobotsTag: p.xRobotsTag, metaRobots: p.metaRobots, noindex: p.noindex,
    canonical: p.canonical, canonicalKind: p.canonicalKind, title: p.title, metaDescription: p.metaDescription, h1: p.h1,
    h1Count: p.h1Count, wordCount: p.wordCount, internalLinks: p.internalLinks, error: p.error, checkedAt: p.checkedAt,
    fingerprint: r.fingerprint ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Writes                                                               */
/* ------------------------------------------------------------------ */

async function insertAudit(meta: AuditMeta, robotsText: string | null) {
  const { error } = await getServerClient()
    .from("index_audits")
    .insert({
      id: meta.id,
      site: meta.site,
      sitemap_url: meta.sitemapUrl,
      user_agent: meta.userAgent,
      status: meta.status,
      source: meta.source,
      sample_target: meta.sampleTarget,
      robots: { ...meta.robots, text: robotsText },
      sections: meta.sections,
      error: meta.error,
      started_at: meta.startedAt,
      finished_at: meta.finishedAt,
    });
  if (error) fail("create the audit", error);
}

async function insertPool(auditId: string, pool: PoolUrl[], checks = new Map<string, PageCheck>()) {
  const rows = pool.map((p) => {
    const c = checks.get(p.url);
    return {
      audit_id: auditId,
      url: p.url,
      section: p.section,
      sitemap_file: p.sitemapFile,
      lastmod: p.lastmod,
      robots_allowed: p.robotsAllowed,
      sample_rank: p.sampleRank,
      check_status: p.sampleRank === null ? null : "pending",
      // Explicit defaults: a bulk insert sends null for keys some rows lack.
      redirect_chain: [],
      noindex: false,
      issues: [],
      ...(c ? checkColumns(c) : {}),
    };
  });
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await getServerClient().from("index_audit_urls").insert(rows.slice(i, i + 500), { defaultToNull: false });
    if (error) fail("store sitemap URLs", error);
  }
}

async function writeIssues(auditId: string, pages: AuditedPage[]) {
  for (let i = 0; i < pages.length; i += 25) {
    const results = await Promise.all(
      pages.slice(i, i + 25).map((p) =>
        getServerClient().from("index_audit_urls").update({ issues: p.issues, similar_url: p.similarUrl, similarity: p.similarity }).eq("audit_id", auditId).eq("url", p.url),
      ),
    );
    const bad = results.find((r) => r.error);
    if (bad?.error) fail("save issues", bad.error);
  }
}

async function finishAudit(auditId: string, pages: AuditedPage[]) {
  await writeIssues(auditId, pages);
  const report = buildReport(pages);
  const summary = Object.fromEntries(report.rows.map((r) => [r.def.code, { affected: r.affected, of: r.of }]));
  const { error } = await getServerClient()
    .from("index_audits")
    .update({ status: "done", finished_at: nowIso(), lease_until: null, summary: { sampled: report.sampled, readable: report.readable, issues: summary } })
    .eq("id", auditId);
  if (error) fail("finish the audit", error);
}

/**
 * Adds lines to an audit's run log. Tolerates tables from before migration 0008
 * (no log column): the audit still saves, only the log is skipped.
 */
export async function appendAuditLog(auditId: string, lines: string[], replace = false) {
  if (!lines.length) return;
  const db = getServerClient();
  let existing: string[] = [];
  if (!replace) {
    const { data, error } = await db.from("index_audits").select("log").eq("id", auditId).maybeSingle();
    if (isMissingColumn(error)) return console.warn("Run log not saved: run migration 0008 to add index_audits.log.");
    if (error) fail("read the audit log", error);
    existing = (data as { log?: string[] } | null)?.log ?? [];
  }
  const { error } = await db.from("index_audits").update({ log: appendLog(existing, lines) }).eq("id", auditId);
  if (isMissingColumn(error)) return console.warn("Run log not saved: run migration 0008 to add index_audits.log.");
  if (error) fail("save the audit log", error);
}

/** Fails fast (before any crawling) when migration 0006 hasn't been run. */
export async function assertTables() {
  const { error } = await getServerClient().from("index_audits").select("id").limit(1);
  if (error) fail("read index_audits", error);
}

/** CLI: store an audit that already ran in memory, pool included. */
export async function saveCompletedAudit(prepared: Prepared, checks: PageCheck[], result: AuditResult) {
  await insertAudit({ ...result.meta, status: "checking", finishedAt: null }, prepared.robotsText);
  try {
    await insertPool(result.meta.id, prepared.pool, new Map(checks.map((c) => [c.url, c])));
    await finishAudit(result.meta.id, result.pages);
  } catch (err) {
    await deleteAudit(result.meta.id); // never leave a half-saved audit for the admin button to resume
    throw err;
  }
}

/** Deletes an audit and (cascade) its URLs. */
export async function deleteAudit(auditId: string) {
  const { error } = await getServerClient().from("index_audits").delete().eq("id", auditId);
  if (error) fail("delete the audit", error);
}

/** Admin: read robots + sitemaps, store the pool and sample, check nothing yet. */
export async function startAudit(): Promise<string> {
  await assertTables();
  const lines: string[] = [];
  const prepared = await prepareAudit({ source: "admin", log: (m) => lines.push(logLine(m)) });
  await insertAudit(prepared.meta, prepared.robotsText);
  try {
    await insertPool(prepared.meta.id, prepared.pool);
  } catch (err) {
    await deleteAudit(prepared.meta.id);
    throw err;
  }
  await appendAuditLog(prepared.meta.id, [...lines, logLine(`Stored ${prepared.pool.length} pool URLs, ${prepared.sample.length} sampled.`)], true);
  return prepared.meta.id;
}

export interface AuditProgress {
  auditId: string;
  status: AuditMeta["status"];
  total: number;
  checked: number;
  checkedNow: number;
}

async function counts(auditId: string) {
  const db = getServerClient();
  const [total, pending] = await Promise.all([
    db.from("index_audit_urls").select("id", { count: "exact", head: true }).eq("audit_id", auditId).not("sample_rank", "is", null),
    db.from("index_audit_urls").select("id", { count: "exact", head: true }).eq("audit_id", auditId).eq("check_status", "pending"),
  ]);
  if (total.error) fail("count pages", total.error);
  if (pending.error) fail("count pages", pending.error);
  return { total: total.count ?? 0, pending: pending.count ?? 0 };
}

/** Admin: checks pending sampled URLs until the deadline, then finishes the audit when none are left. */
export async function processAudit(auditId: string, deadlineMs: number): Promise<AuditProgress> {
  const db = getServerClient();
  const started = Date.now();
  const leaseUntil = new Date(started + LEASE_MS).toISOString();
  const { data: leased, error: leaseError } = await db
    .from("index_audits")
    .update({ lease_until: leaseUntil })
    .eq("id", auditId)
    .eq("status", "checking")
    .or(`lease_until.is.null,lease_until.lt.${new Date(started).toISOString()}`)
    .select(AUDIT_COLUMNS);
  if (leaseError) fail("lock the audit", leaseError);
  if (!leased?.length) {
    const { data, error } = await db.from("index_audits").select("status").eq("id", auditId).maybeSingle();
    if (error) fail("read the audit", error);
    if (!data) throw new Error("Audit not found.");
    if ((data as { status: string }).status !== "checking") {
      const c = await counts(auditId);
      return { auditId, status: (data as { status: AuditMeta["status"] }).status, total: c.total, checked: c.total - c.pending, checkedNow: 0 };
    }
    throw new AuditBusyError();
  }
  const audit = leased[0] as AuditRow;
  const robots = audit.robots.text ? parseRobots(audit.robots.text) : null;
  if (audit.robots.crawlDelay) setHostGap(new URL(audit.site).host, audit.robots.crawlDelay * 1000);

  let checkedNow = 0;
  const log: string[] = [];
  try {
    startChunk();
    const { data: pending, error } = await db
      .from("index_audit_urls")
      .select("url, section, robots_allowed, sample_rank")
      .eq("audit_id", auditId)
      .eq("check_status", "pending")
      .order("sample_rank", { ascending: true })
      .limit(80);
    if (error) fail("load pending pages", error);
    for (const p of (pending ?? []) as { url: string; section: string; robots_allowed: boolean }[]) {
      if (Date.now() - started > deadlineMs) break;
      const c = await checkPage({ url: p.url, section: p.section, robotsAllowed: p.robots_allowed }, robots, nowIso);
      const { error: upErr } = await db.from("index_audit_urls").update(checkColumns(c)).eq("audit_id", auditId).eq("url", p.url);
      if (upErr) fail("save a page check", upErr);
      if (c.status !== "done" || (c.httpStatus ?? 200) >= 400) log.push(logLine(`${c.status}${c.httpStatus ? ` ${c.httpStatus}` : ""} ${c.url}${c.error ? ` (${c.error})` : ""}`));
      checkedNow++;
    }
    log.push(logLine(`Chunk: checked ${checkedNow} pages.`));

    const c = await counts(auditId);
    if (c.pending === 0) {
      const all: PageRow[] = [];
      for (let from = 0; ; from += 1000) {
        const { data, error: e } = await db.from("index_audit_urls").select(`${PAGE_COLUMNS}, fingerprint`).eq("audit_id", auditId).not("sample_rank", "is", null).order("sample_rank").range(from, from + 999);
        if (e) fail("load checked pages", e);
        all.push(...((data ?? []) as PageRow[]));
        if (!data || data.length < 1000) break;
      }
      await finishAudit(auditId, auditPages(all.map(rowToCheck)));
      log.push(logLine("Audit finished."));
      return { auditId, status: "done", total: c.total, checked: c.total, checkedNow };
    }
    return { auditId, status: "checking", total: c.total, checked: c.total - c.pending, checkedNow };
  } catch (err) {
    log.push(logLine(`Chunk failed: ${err instanceof Error ? err.message : String(err)}`));
    throw err;
  } finally {
    await appendAuditLog(auditId, log).catch((e) => console.error("Couldn't save the audit log:", e));
    await db.from("index_audits").update({ lease_until: null }).eq("id", auditId).eq("status", "checking");
  }
}

/** The audit an admin started but didn't finish, if any (so the button resumes it). */
export async function unfinishedAuditId(): Promise<string | null> {
  const { data, error } = await getServerClient().from("index_audits").select("id").eq("status", "checking").order("started_at", { ascending: false }).limit(1);
  if (error) fail("read audits", error);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

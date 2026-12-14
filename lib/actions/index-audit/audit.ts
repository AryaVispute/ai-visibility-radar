/**
 * Index Health Audit orchestration.
 *   prepareAudit   robots.txt → sitemaps → URL pool → deterministic sample
 *   runInMemory    CLI: prepare, check every sampled URL, analyze
 *   start/process  admin button: the same steps stored in Supabase, in chunks
 */
import { randomUUID } from "node:crypto";
import { checkPage } from "./check";
import { markHostBusy, politeGet, setHostGap, USER_AGENT } from "./fetcher";
import { auditPages, buildReport } from "./issues";
import { crawlDelayFor, parseRobots, ruleCountFor, type Robots } from "./robots";
import { allocateSample, discover } from "./sitemap";
import type { AuditMeta, AuditResult, PageCheck, PoolUrl, RobotsSummary } from "./types";

export const SITE = "https://aeroleads.com";
export const SITEMAP_URL = "https://aeroleads.com/sitemap.xml";
export const MAX_SAMPLE = 300;

const nowIso = () => new Date().toISOString();

export interface Prepared {
  meta: AuditMeta;
  robots: Robots | null;
  robotsText: string | null;
  pool: PoolUrl[];
  sample: PoolUrl[];
  failures: { url: string; error: string }[];
}

export async function prepareAudit(opts: { sample?: number; source: "cli" | "admin"; log?: (m: string) => void }): Promise<Prepared> {
  const log = opts.log ?? (() => {});
  const target = Math.min(MAX_SAMPLE, Math.max(1, opts.sample ?? MAX_SAMPLE));
  const host = new URL(SITE).host;
  const robotsUrl = new URL("/robots.txt", SITE).toString();

  log(`robots.txt: ${robotsUrl}`);
  let robots: Robots | null = null;
  let robotsText: string | null = null;
  let robotsStatus: number | null = null;
  try {
    const r = await politeGet(robotsUrl, "text/plain,*/*;q=0.5");
    robotsStatus = r.status;
    if (r.status === 200) {
      robotsText = r.body.slice(0, 100_000);
      robots = parseRobots(robotsText);
    }
  } catch (err) {
    log(`  robots.txt failed: ${err instanceof Error ? err.message : err}`);
  }
  const delay = robots ? crawlDelayFor(robots, USER_AGENT) : null;
  if (delay) setHostGap(host, delay * 1000);
  const robotsSummary: RobotsSummary = {
    url: robotsUrl,
    fetched: robots !== null,
    status: robotsStatus,
    crawlDelay: delay,
    sitemaps: robots?.sitemaps ?? [],
    rules: robots ? ruleCountFor(robots, USER_AGENT) : 0,
    text: robotsText,
  };
  log(`  status ${robotsStatus ?? "—"}, crawl-delay ${delay ?? "none"}, ${robotsSummary.rules} rules for us, ${robotsSummary.sitemaps.length} Sitemap lines`);

  const sameSite = robotsSummary.sitemaps.filter((s) => {
    try {
      return new URL(s).host === host;
    } catch {
      return false;
    }
  });
  const { sections, pool, failures } = await discover({ site: SITE, sitemapUrl: SITEMAP_URL, extraSitemaps: sameSite, robots, userAgent: USER_AGENT, log });
  const sample = allocateSample(pool, sections, target);

  return {
    meta: {
      id: randomUUID(),
      site: SITE,
      sitemapUrl: SITEMAP_URL,
      userAgent: USER_AGENT,
      status: "checking",
      source: opts.source,
      startedAt: nowIso(),
      finishedAt: null,
      sampleTarget: target,
      robots: robotsSummary,
      sections,
      error: failures.length ? `${failures.length} sitemap file(s) failed to load: ${failures.map((f) => `${f.url} (${f.error})`).join("; ")}` : null,
    },
    robots,
    robotsText,
    pool,
    sample,
    failures,
  };
}

export async function checkSample(sample: PoolUrl[], robots: Robots | null, onPage?: (c: PageCheck, i: number) => void): Promise<(PageCheck & { sampleRank: number })[]> {
  const out: (PageCheck & { sampleRank: number })[] = [];
  for (const [i, p] of sample.entries()) {
    const c = await checkPage(p, robots, nowIso);
    out.push({ ...c, sampleRank: p.sampleRank ?? i });
    onPage?.(c, i);
  }
  return out;
}

/** CLI path: the whole audit in one process. */
export async function runInMemory(opts: { sample?: number; log?: (m: string) => void; onPage?: (c: PageCheck, i: number, total: number) => void }) {
  const prepared = await prepareAudit({ sample: opts.sample, source: "cli", log: opts.log });
  const checks = await checkSample(prepared.sample, prepared.robots, (c, i) => opts.onPage?.(c, i, prepared.sample.length));
  const pages = auditPages(checks);
  const result: AuditResult = { meta: { ...prepared.meta, status: "done", finishedAt: nowIso() }, pages };
  return { prepared, checks, result, report: buildReport(pages) };
}

/** Lets a chunk start safely right after the previous chunk's last request. */
export function startChunk() {
  markHostBusy(new URL(SITE).host);
}

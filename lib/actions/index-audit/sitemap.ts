/**
 * Sitemap discovery. Handles sitemap index files at any depth. Every index is
 * read; leaf files are capped per section (first, middle, last) because a
 * section can list hundreds of 50,000-URL files. Counts say exactly what was read.
 */
import { createHash } from "node:crypto";
import { politeGet } from "./fetcher";
import { isAllowed, type Robots } from "./robots";
import type { PoolUrl, SitemapSection } from "./types";

/** Leaf sitemap files read per section. */
export const LEAF_FILES_PER_SECTION = 3;
/** URLs kept per section in the stored pool (hash order, so the pick is stable and spread). */
export const POOL_PER_SECTION = 1000;
const MAX_DEPTH = 4;

export interface ParsedSitemap {
  kind: "index" | "urlset" | "unknown";
  entries: { loc: string; lastmod: string | null }[];
}

const decode = (s: string) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();

export function parseSitemap(xml: string): ParsedSitemap {
  const kind = /<sitemapindex[\s>]/i.test(xml) ? "index" : /<urlset[\s>]/i.test(xml) ? "urlset" : "unknown";
  const tag = kind === "index" ? "sitemap" : "url";
  const entries: ParsedSitemap["entries"] = [];
  const re = new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, "gi");
  for (const m of xml.matchAll(re)) {
    const loc = /<loc>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/loc>/i.exec(m[0]);
    if (!loc) continue;
    const lastmod = /<lastmod>([\s\S]*?)<\/lastmod>/i.exec(m[0]);
    entries.push({ loc: decode(loc[1]), lastmod: lastmod ? decode(lastmod[1]) : null });
  }
  return { kind, entries };
}

/** first, middle, last (or fewer): a deterministic spread. */
export function spread<T>(items: T[], n: number): T[] {
  if (items.length <= n) return items;
  if (n === 1) return [items[0]];
  const picks = new Set<number>();
  for (let i = 0; i < n; i++) picks.add(Math.round((i * (items.length - 1)) / (n - 1)));
  return [...picks].map((i) => items[i]);
}

/** Section name from a sitemap URL: /sitemaps/<name>/… → name, else the file name. */
export function sectionName(sitemapUrl: string): string {
  const path = new URL(sitemapUrl).pathname;
  const m = /^\/sitemaps\/([^/]+)/.exec(path);
  if (m) return m[1];
  return path.replace(/^\//, "").replace(/\.xml(\.gz)?$/i, "") || "root";
}

export const hashKey = (url: string) => createHash("sha1").update(url).digest("hex");

interface Fetched {
  parsed: ParsedSitemap;
}

async function fetchSitemap(url: string, log: (m: string) => void): Promise<Fetched> {
  const r = await politeGet(url, "application/xml,text/xml;q=0.9,*/*;q=0.5");
  if (r.status !== 200) throw new Error(`HTTP ${r.status}`);
  if (r.truncated) log(`  ${url}: larger than the size cap, read partially`);
  return { parsed: parseSitemap(r.body) };
}

export interface Discovery {
  sections: SitemapSection[];
  pool: PoolUrl[];
  /** Sitemap files that failed to load, with the reason. */
  failures: { url: string; error: string }[];
}

/**
 * Reads the main sitemap plus any extra sitemaps robots.txt lists. Each child
 * of the main index (and each extra sitemap) is one section.
 */
export async function discover(opts: {
  site: string;
  sitemapUrl: string;
  extraSitemaps: string[];
  robots: Robots | null;
  userAgent: string;
  log?: (m: string) => void;
}): Promise<Discovery> {
  const log = opts.log ?? (() => {});
  const host = new URL(opts.site).host;
  const failures: Discovery["failures"] = [];
  const sectionRoots: string[] = [];

  const main = await fetchSitemap(opts.sitemapUrl, log);
  if (main.parsed.kind === "index") sectionRoots.push(...main.parsed.entries.map((e) => e.loc));
  else sectionRoots.push(opts.sitemapUrl);
  for (const extra of opts.extraSitemaps) if (!sectionRoots.includes(extra) && extra !== opts.sitemapUrl) sectionRoots.push(extra);

  const sections: SitemapSection[] = [];
  const pool: PoolUrl[] = [];

  for (const root of sectionRoots) {
    const name = sectionName(root);
    let filesListed = 0;
    let filesRead = 0;
    let urlsInFilesRead = 0;
    const fileUrlCounts: number[] = [];
    const urls: { loc: string; lastmod: string | null; file: string }[] = [];

    // Walk indexes fully; read only a spread of leaf files. A child is counted
    // as a leaf when listed, and swapped for its own children if it is an index.
    const walk = async (url: string, depth: number, countedAsLeaf: boolean, preloaded?: ParsedSitemap): Promise<void> => {
      let parsed = preloaded;
      if (!parsed) {
        try {
          parsed = (await fetchSitemap(url, log)).parsed;
        } catch (err) {
          failures.push({ url, error: err instanceof Error ? err.message : String(err) });
          return;
        }
      }
      if (parsed.kind === "index" && depth < MAX_DEPTH) {
        const children = parsed.entries.map((e) => e.loc);
        filesListed += children.length - (countedAsLeaf ? 1 : 0);
        for (const child of spread(children, LEAF_FILES_PER_SECTION)) await walk(child, depth + 1, true);
        return;
      }
      if (!countedAsLeaf) filesListed += 1;
      filesRead += 1;
      urlsInFilesRead += parsed.entries.length;
      fileUrlCounts.push(parsed.entries.length);
      for (const e of parsed.entries) urls.push({ loc: e.loc, lastmod: e.lastmod, file: url });
      log(`  ${name}: ${url} → ${parsed.entries.length} URLs`);
    };

    log(`Section ${name}: ${root}`);
    await walk(root, 1, false, root === opts.sitemapUrl ? main.parsed : undefined);

    // Same-site URLs only, de-duplicated, in hash order, capped.
    const seen = new Set<string>();
    const kept = urls
      .filter((u) => {
        try {
          return new URL(u.loc).host.replace(/^www\./, "") === host.replace(/^www\./, "");
        } catch {
          return false;
        }
      })
      .filter((u) => (seen.has(u.loc) ? false : (seen.add(u.loc), true)))
      .map((u) => ({ ...u, key: hashKey(u.loc) }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .slice(0, POOL_PER_SECTION);

    let robotsBlocked = 0;
    for (const u of kept) {
      const allowed = opts.robots ? isAllowed(opts.robots, opts.userAgent, u.loc) : true;
      if (!allowed) robotsBlocked += 1;
      pool.push({ url: u.loc, section: name, sitemapFile: u.file, lastmod: u.lastmod, robotsAllowed: allowed, sampleRank: null });
    }
    const exact = filesRead === filesListed;
    const section: SitemapSection = {
      name,
      url: root,
      filesListed,
      filesRead,
      urlsInFilesRead,
      fileUrlCounts,
      estimatedUrls: 0,
      exact,
      urlsStored: kept.length,
      robotsBlocked,
      sampled: 0,
    };
    section.estimatedUrls = estimateUrls(section);
    sections.push(section);
  }
  return { sections, pool, failures };
}

/**
 * URLs a section lists. Exact when every file was read. Otherwise the files
 * before the last are assumed as full as the non-last files read (sitemap
 * generators fill files to a fixed size), plus the last file's exact count.
 */
export function estimateUrls(s: Pick<SitemapSection, "filesListed" | "filesRead" | "urlsInFilesRead" | "fileUrlCounts">): number {
  const counts = s.fileUrlCounts ?? [];
  if (s.filesRead === s.filesListed || counts.length === 0) return s.urlsInFilesRead;
  if (counts.length === 1) return counts[0] * s.filesListed;
  const full = counts.slice(0, -1);
  const avg = full.reduce((a, b) => a + b, 0) / full.length;
  return Math.round(avg * (s.filesListed - 1) + counts[counts.length - 1]);
}

/**
 * Picks up to `target` URLs spread evenly across sections (water-filling: a
 * small section gives its unused share to the others). Within a section the
 * pool is already in hash order, so the first n are a stable, spread pick.
 */
export function allocateSample(pool: PoolUrl[], sections: SitemapSection[], target: number): PoolUrl[] {
  const bySection = new Map<string, PoolUrl[]>();
  for (const p of pool) bySection.set(p.section, [...(bySection.get(p.section) ?? []), p]);
  const quota = new Map<string, number>();
  let remaining = target;
  let open = sections.filter((s) => (bySection.get(s.name)?.length ?? 0) > 0).map((s) => s.name);
  while (remaining > 0 && open.length > 0) {
    const share = Math.max(1, Math.floor(remaining / open.length));
    const next: string[] = [];
    for (const name of open) {
      if (remaining <= 0) break;
      const have = quota.get(name) ?? 0;
      const room = (bySection.get(name)?.length ?? 0) - have;
      const take = Math.min(share, room, remaining);
      quota.set(name, have + take);
      remaining -= take;
      if (room - take > 0) next.push(name);
    }
    open = next;
  }
  const sample: PoolUrl[] = [];
  for (const s of sections) {
    const n = quota.get(s.name) ?? 0;
    s.sampled = n;
    sample.push(...(bySection.get(s.name) ?? []).slice(0, n));
  }
  sample.forEach((p, i) => (p.sampleRank = i));
  return sample;
}

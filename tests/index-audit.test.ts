import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractFacts, hasNoindex, minhash, sameUrl, similarity } from "../lib/actions/index-audit/html";
import { auditPages, buildReport, toCsv } from "../lib/actions/index-audit/issues";
import { crawlDelayFor, isAllowed, parseRobots } from "../lib/actions/index-audit/robots";
import { allocateSample, estimateUrls, parseSitemap, sectionName, spread } from "../lib/actions/index-audit/sitemap";
import type { PageCheck, PoolUrl, SitemapSection } from "../lib/actions/index-audit/types";

const UA = "AIVisibilityRadar-IndexAudit/1.0";

describe("robots.txt", () => {
  const robots = parseRobots(`User-agent: *\nAllow: /\nDisallow: /search?*\nDisallow: /*.json\nAllow: /pricing\nCrawl-delay: 1\nSitemap: https://x.com/s.xml\n\nUser-agent: GPTBot\nDisallow: /`);
  it("uses the * group for an unknown agent", () => {
    assert.equal(isAllowed(robots, UA, "https://x.com/c/acme"), true);
    assert.equal(isAllowed(robots, UA, "https://x.com/search?q=a"), false);
    assert.equal(isAllowed(robots, UA, "https://x.com/data.json"), false);
    assert.equal(crawlDelayFor(robots, UA), 1);
    assert.deepEqual(robots.sitemaps, ["https://x.com/s.xml"]);
  });
  it("uses a named group when it matches", () => {
    assert.equal(isAllowed(robots, "GPTBot/1.0", "https://x.com/c/acme"), false);
  });
});

describe("sitemaps", () => {
  it("parses index and urlset files", () => {
    const idx = parseSitemap(`<sitemapindex><sitemap><loc>https://x.com/a.xml</loc><lastmod>2026-10-01</lastmod></sitemap></sitemapindex>`);
    assert.equal(idx.kind, "index");
    assert.deepEqual(idx.entries, [{ loc: "https://x.com/a.xml", lastmod: "2026-10-01" }]);
    const set = parseSitemap(`<urlset><url><loc>https://x.com/a?b=1&amp;c=2</loc></url></urlset>`);
    assert.equal(set.kind, "urlset");
    assert.equal(set.entries[0].loc, "https://x.com/a?b=1&c=2");
  });
  it("spreads picks and names sections", () => {
    assert.deepEqual(spread([1, 2, 3, 4, 5, 6, 7], 3), [1, 4, 7]);
    assert.equal(sectionName("https://x.com/sitemaps/in/priority.xml"), "in");
    assert.equal(sectionName("https://x.com/marketing-sitemap.xml"), "marketing-sitemap");
  });
  it("estimates URLs from full files plus the exact last file", () => {
    assert.equal(estimateUrls({ filesListed: 56, filesRead: 3, urlsInFilesRead: 114614, fileUrlCounts: [50000, 50000, 14614] }), 55 * 50000 + 14614);
    assert.equal(estimateUrls({ filesListed: 1, filesRead: 1, urlsInFilesRead: 27, fileUrlCounts: [27] }), 27);
  });
  it("allocates the sample evenly and deterministically", () => {
    const pool: PoolUrl[] = [];
    const sections = ["a", "b", "c"].map((name) => ({ name }) as SitemapSection);
    for (let i = 0; i < 50; i++) pool.push({ url: `https://x.com/a/${i}`, section: "a", sitemapFile: "", lastmod: null, robotsAllowed: true, sampleRank: null });
    for (let i = 0; i < 3; i++) pool.push({ url: `https://x.com/b/${i}`, section: "b", sitemapFile: "", lastmod: null, robotsAllowed: true, sampleRank: null });
    for (let i = 0; i < 50; i++) pool.push({ url: `https://x.com/c/${i}`, section: "c", sitemapFile: "", lastmod: null, robotsAllowed: true, sampleRank: null });
    const s = allocateSample(pool, sections, 30);
    assert.equal(s.length, 30);
    assert.deepEqual(sections.map((x) => x.sampled), [14, 3, 13]);
    assert.deepEqual(s.map((p) => p.sampleRank), [...Array(30).keys()]);
  });
});

describe("html facts", () => {
  const html = `<html><head><title>Acme &amp; Co | AeroLeads</title><meta name="description" content="Emails at Acme"><meta name="robots" content="index, follow"><link rel="canonical" href="/c/acme/"></head>
  <body><nav><a href="/pricing">Pricing</a></nav><main><h1>Acme</h1><p>${"word ".repeat(30)}</p><a href="https://aeroleads.com/c/beta#x">B</a><a href="https://other.com">O</a></main><footer>footer words here</footer></body></html>`;
  it("extracts head tags, H1, words and internal links", () => {
    const f = extractFacts(html, "https://aeroleads.com/c/acme");
    assert.equal(f.title, "Acme & Co | AeroLeads");
    assert.equal(f.metaDescription, "Emails at Acme");
    assert.equal(f.canonical, "https://aeroleads.com/c/acme/");
    assert.equal(f.h1, "Acme");
    assert.equal(f.wordCount, 33); // main only: "Acme" + 30 words + link texts "B" and "O"
    assert.equal(f.internalLinks, 2); // /pricing (in body) and /c/beta
    assert.equal(sameUrl(f.canonical!, "https://www.aeroleads.com/c/acme"), true);
  });
  it("reads noindex in meta robots and X-Robots-Tag", () => {
    assert.equal(hasNoindex("index, follow"), false);
    assert.equal(hasNoindex("noindex,nofollow"), true);
    assert.equal(hasNoindex("googlebot: noindex"), true);
    assert.equal(hasNoindex("none"), true);
  });
  it("scores identical text as similar and different text as not", () => {
    const a = minhash("alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu")!;
    const b = minhash("alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu")!;
    const c = minhash("one two three four five six seven eight nine ten eleven twelve")!;
    assert.equal(similarity(a, b), 1);
    assert.ok(similarity(a, c) < 0.2);
  });
});

function page(over: Partial<PageCheck> & { url: string }, rank: number): PageCheck & { sampleRank: number } {
  return {
    section: "c",
    status: "done",
    httpStatus: 200,
    redirectChain: [],
    finalUrl: over.url,
    responseMs: 200,
    xRobotsTag: null,
    metaRobots: null,
    noindex: false,
    canonical: over.url,
    canonicalKind: "self",
    title: `Title ${rank}`,
    metaDescription: `Desc ${rank}`,
    h1: "H",
    h1Count: 1,
    wordCount: 600,
    internalLinks: 10,
    fingerprint: null,
    error: null,
    checkedAt: null,
    ...over,
    sampleRank: rank,
  };
}

describe("issues", () => {
  const same = minhash("the same template text repeated for every company page with only a name changed")!;
  const pages = auditPages([
    page({ url: "https://x.com/c/a", fingerprint: same, wordCount: 100, title: "Dup" }, 0),
    page({ url: "https://x.com/c/b", fingerprint: same, title: "Dup", canonicalKind: "other", canonical: "https://x.com/" }, 1),
    page({ url: "https://x.com/c/c", status: "challenged", httpStatus: 403, wordCount: null }, 2),
    page({ url: "https://x.com/c/d", noindex: true, redirectChain: [{ url: "https://x.com/c/d0", status: 301 }, { url: "https://x.com/c/d1", status: 301 }] }, 3),
  ]);
  it("flags per-page and cross-page issues", () => {
    assert.deepEqual(pages[0].issues.sort(), ["duplicate_title", "near_duplicate", "thin_content"]);
    assert.deepEqual(pages[1].issues.sort(), ["canonical_other", "duplicate_title", "near_duplicate"]);
    assert.deepEqual(pages[2].issues, ["challenged"]);
    assert.deepEqual(pages[3].issues.sort(), ["noindex", "redirect_chain"]);
  });
  it("builds shares on the right base and ranks fixes", () => {
    const r = buildReport(pages);
    assert.equal(r.sampled, 4);
    assert.equal(r.readable, 3);
    const thin = r.rows.find((x) => x.def.code === "thin_content")!;
    assert.deepEqual([thin.affected, thin.of], [1, 3]);
    assert.equal(r.fixes[0].affected, 2);
  });
  it("escapes CSV cells and neutralizes formulas", () => {
    const csv = toCsv([{ ...pages[0], title: '=HYPERLINK("x")' }]);
    assert.match(csv, /"'=HYPERLINK\(""x""\)"/);
  });
});

describe("AI crawler access", () => {
  it("reports allowed, blocked and not mentioned from robots.txt", async () => {
    const { aiCrawlerAccess } = await import("../lib/actions/index-audit/ai-crawlers");
    const robots = parseRobots(
      `User-agent: *\nAllow: /\nDisallow: /api/\n\nUser-agent: OAI-SearchBot\nUser-agent: ChatGPT-User\nAllow: /\nDisallow: /api/\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: CCBot\nUser-agent: ClaudeBot\nDisallow: /`,
    );
    const byAgent = Object.fromEntries(aiCrawlerAccess(robots, "https://x.com").map((c) => [c.agent, [c.status, c.fallbackAllowed]]));
    assert.deepEqual(byAgent["GPTBot"], ["blocked", null]);
    assert.deepEqual(byAgent["ClaudeBot"], ["blocked", null]);
    assert.deepEqual(byAgent["CCBot"], ["blocked", null]);
    assert.deepEqual(byAgent["ChatGPT-User"], ["allowed", null]);
    assert.deepEqual(byAgent["OAI-SearchBot"], ["allowed", null]);
    assert.deepEqual(byAgent["Google-Extended"], ["not_mentioned", true]);
    assert.deepEqual(byAgent["Claude-User"], ["not_mentioned", true]);
  });
});

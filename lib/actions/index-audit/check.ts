/** Checks one sampled URL: status, redirects, robots directives, canonical, content facts. */
import { isBotChallenge, politeGet, USER_AGENT } from "./fetcher";
import { canonicalFromLinkHeader, extractFacts, hasNoindex, minhash, sameUrl } from "./html";
import { isAllowed, type Robots } from "./robots";
import type { PageCheck, PoolUrl, RedirectHop } from "./types";

const MAX_HOPS = 5;

function empty(p: Pick<PoolUrl, "url" | "section">): PageCheck {
  return {
    url: p.url,
    section: p.section,
    status: "pending",
    httpStatus: null,
    redirectChain: [],
    finalUrl: null,
    responseMs: null,
    xRobotsTag: null,
    metaRobots: null,
    noindex: false,
    canonical: null,
    canonicalKind: null,
    title: null,
    metaDescription: null,
    h1: null,
    h1Count: null,
    wordCount: null,
    internalLinks: null,
    fingerprint: null,
    error: null,
    checkedAt: null,
  };
}

export async function checkPage(p: Pick<PoolUrl, "url" | "section" | "robotsAllowed">, robots: Robots | null, nowIso: () => string): Promise<PageCheck> {
  const out = empty(p);
  if (!p.robotsAllowed) return { ...out, status: "blocked_robots", checkedAt: nowIso() };

  const chain: RedirectHop[] = [];
  let url = p.url;
  try {
    for (let hop = 0; ; hop++) {
      const r = await politeGet(url);
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) {
        chain.push({ url, status: r.status });
        const next = new URL(r.headers.get("location")!, url).toString();
        const sameHost = new URL(next).host.replace(/^www\./, "") === new URL(p.url).host.replace(/^www\./, "");
        if (hop + 1 >= MAX_HOPS || !sameHost || (robots && !isAllowed(robots, USER_AGENT, next))) {
          // Stop: too many hops, another site, or a target we may not fetch.
          return { ...out, status: "done", httpStatus: r.status, redirectChain: chain, finalUrl: next, responseMs: r.ttfbMs, checkedAt: nowIso(), error: hop + 1 >= MAX_HOPS ? "Too many redirects" : null };
        }
        url = next;
        continue;
      }
      const base = { ...out, httpStatus: r.status, redirectChain: chain, finalUrl: url, responseMs: r.ttfbMs, checkedAt: nowIso() };
      if (isBotChallenge(r)) return { ...base, status: "challenged" };
      const xRobots = r.headers.get("x-robots-tag");
      const isHtml = /html/i.test(r.headers.get("content-type") ?? "html");
      if (r.status !== 200 || !isHtml) return { ...base, status: "done", xRobotsTag: xRobots, noindex: hasNoindex(xRobots) };

      const facts = extractFacts(r.body, url);
      const canonical = facts.canonical ?? canonicalFromLinkHeader(r.headers.get("link"), url);
      return {
        ...base,
        status: "done",
        xRobotsTag: xRobots,
        metaRobots: facts.metaRobots,
        noindex: hasNoindex(xRobots) || hasNoindex(facts.metaRobots),
        canonical,
        canonicalKind: canonical ? (sameUrl(canonical, url) ? "self" : "other") : "missing",
        title: facts.title,
        metaDescription: facts.metaDescription,
        h1: facts.h1,
        h1Count: facts.h1Count,
        wordCount: facts.wordCount,
        internalLinks: facts.internalLinks,
        fingerprint: minhash(facts.mainText),
      };
    }
  } catch (err) {
    const message = err instanceof Error ? (err.name === "TimeoutError" ? "Timed out after 20 s" : err.message) : String(err);
    return { ...out, status: "error", redirectChain: chain, error: message, checkedAt: nowIso() };
  }
}

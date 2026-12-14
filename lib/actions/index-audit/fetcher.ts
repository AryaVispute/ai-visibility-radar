/**
 * Polite HTTP fetcher shared by every Radar Actions crawler:
 * - a clear user agent that links to this project,
 * - at most 1 request per second per host (more if robots.txt asks),
 * - manual redirects (each hop counts as a request), a timeout and a size cap.
 * It never retries with another user agent and never tries to get past bot protection.
 */
import { LIVE_URL } from "../../site";

export const USER_AGENT = `AIVisibilityRadar-IndexAudit/1.0 (+${LIVE_URL}/actions/index-health)`;
/** Mention Gap Finder's crawler (module 2): same rules, its own name and info page. */
export const MENTION_GAPS_USER_AGENT = `AIVisibilityRadar-MentionGaps/1.0 (+${LIVE_URL}/actions/mention-gaps)`;
export const MIN_GAP_MS = 1000;
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 12 * 1024 * 1024; // leaf sitemaps are ~6 MB

const lastRequestAt = new Map<string, number>();
const gapOverride = new Map<string, number>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Raises the gap for a host (e.g. robots.txt Crawl-delay). Never lowers it below 1 s. */
export function setHostGap(host: string, ms: number) {
  gapOverride.set(host, Math.max(MIN_GAP_MS, ms));
}

/** Waits until this host may be requested again, then marks the request. */
async function pace(host: string) {
  const gap = gapOverride.get(host) ?? MIN_GAP_MS;
  const last = lastRequestAt.get(host);
  if (last !== undefined) {
    const wait = last + gap - Date.now();
    if (wait > 0) await sleep(wait);
  }
  lastRequestAt.set(host, Date.now());
}

/** Treats the first request of a new process like it followed one just now (chunked runs). */
export function markHostBusy(host: string) {
  lastRequestAt.set(host, Date.now());
}

export interface FetchResult {
  status: number;
  headers: Headers;
  body: string;
  /** Time to response headers, ms. */
  ttfbMs: number;
  truncated: boolean;
}

async function readCapped(res: Response): Promise<{ text: string; truncated: boolean }> {
  if (!res.body) return { text: "", truncated: false };
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      truncated = true;
      await reader.cancel();
      break;
    }
    chunks.push(value);
  }
  return { text: Buffer.concat(chunks).toString("utf8"), truncated };
}

/** One paced GET without following redirects. */
export async function politeGet(url: string, accept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", userAgent = USER_AGENT): Promise<FetchResult> {
  await pace(new URL(url).host);
  const started = performance.now();
  const res = await fetch(url, {
    redirect: "manual",
    headers: { "User-Agent": userAgent, Accept: accept, "Accept-Language": "en-US,en;q=0.9" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const ttfbMs = Math.round(performance.now() - started);
  const isRedirect = res.status >= 300 && res.status < 400;
  const { text, truncated } = isRedirect ? (await res.body?.cancel(), { text: "", truncated: false }) : await readCapped(res);
  return { status: res.status, headers: res.headers, body: text, ttfbMs, truncated };
}

/** Cloudflare (and similar) bot challenge: we can't see the page, and we don't try to. */
export function isBotChallenge(r: Pick<FetchResult, "status" | "headers" | "body">): boolean {
  if (r.headers.get("cf-mitigated") === "challenge") return true;
  return (r.status === 403 || r.status === 503) && /<title>\s*Just a moment\.\.\.\s*<\/title>/i.test(r.body.slice(0, 4000));
}

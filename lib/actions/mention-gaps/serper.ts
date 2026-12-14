/**
 * Serper.dev Google search (free signup credits, no card). US results only.
 * One request per keyword, capped per run. Never called without SERPER_API_KEY.
 */
import type { SearchHit } from "./types";

export class SearchKeyMissingError extends Error {
  constructor() {
    super("SERPER_API_KEY is not set. Add it to .env.local (and Vercel) to run searches.");
  }
}

/** Out of free credits, rate limited, or the key was refused. Never retried with another provider. */
export class SearchLimitError extends Error {}

interface SerperOrganic {
  title?: string;
  link?: string;
  snippet?: string;
  position?: number;
  date?: string;
  displayedLink?: string;
}

export interface SearchOptions {
  num?: number;
  /** Google time filter, e.g. "qdr:m6" (past 6 months). */
  tbs?: string;
}

const TIMEOUT_MS = 20_000;

export async function searchUs(keyword: string, opts: SearchOptions = {}): Promise<SearchHit[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new SearchKeyMissingError();
  let res: Response;
  try {
    res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify({ q: keyword, gl: "us", hl: "en", num: opts.num ?? 10, ...(opts.tbs ? { tbs: opts.tbs } : {}) }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (err) {
    throw new Error(err instanceof Error && err.name === "TimeoutError" ? `Serper didn't answer within ${TIMEOUT_MS / 1000} s. Try again later.` : `Couldn't reach Serper: ${err instanceof Error ? err.message : err}`);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 200);
    if (res.status === 429) throw new SearchLimitError("Serper rate limit reached. Wait a minute and run again.");
    if (res.status === 401 || res.status === 403) throw new SearchLimitError("Serper refused the key (HTTP " + res.status + "). Check SERPER_API_KEY.");
    if (res.status === 402 || /credit|quota/i.test(text)) throw new SearchLimitError("Serper's free credits are used up. The tool won't switch to a paid search.");
    throw new Error(`Serper search failed (HTTP ${res.status}): ${text}`);
  }
  const data = (await res.json()) as { organic?: SerperOrganic[] };
  return (data.organic ?? [])
    .filter((o): o is Required<Pick<SerperOrganic, "link" | "position">> & SerperOrganic => typeof o.link === "string" && typeof o.position === "number")
    .map((o) => ({ keyword, position: o.position, url: o.link, title: o.title ?? "", snippet: o.snippet ?? "", date: o.date ?? null, displayedLink: o.displayedLink ?? null }));
}

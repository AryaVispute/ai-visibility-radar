/**
 * Serper.dev Google search (free signup credits, no card). US results only.
 * One request per keyword, capped per run. Never called without SERPER_API_KEY.
 */
import type { SearchHit } from "./types";

export class SearchKeyMissingError extends Error {
  constructor() {
    super("SERPER_API_KEY is not set. Add it to .env.local (and Vercel) to run the Mention Gap Finder.");
  }
}

interface SerperOrganic {
  title?: string;
  link?: string;
  snippet?: string;
  position?: number;
}

export async function searchUs(keyword: string, num = 10): Promise<SearchHit[]> {
  const key = process.env.SERPER_API_KEY;
  if (!key) throw new SearchKeyMissingError();
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: keyword, gl: "us", hl: "en", num }),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (!res.ok) {
    const text = (await res.text().catch(() => "")).slice(0, 200);
    throw new Error(`Serper search failed (HTTP ${res.status}): ${text}`);
  }
  const data = (await res.json()) as { organic?: SerperOrganic[] };
  return (data.organic ?? [])
    .filter((o): o is Required<Pick<SerperOrganic, "link" | "position">> & SerperOrganic => typeof o.link === "string" && typeof o.position === "number")
    .map((o) => ({ keyword, position: o.position, url: o.link, title: o.title ?? "", snippet: o.snippet ?? "" }));
}

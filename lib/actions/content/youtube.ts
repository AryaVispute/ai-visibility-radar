/**
 * YouTube Data API v3 (official, free quota: 10,000 units a day, no billing).
 * search.list costs 100 units, videos.list 1. The Content Engine makes at most
 * MAX_YOUTUBE_SEARCHES searches plus one videos.list call per run (~610 units).
 * Only public metadata is read (title, channel, date, views); no video is downloaded.
 */

export const MAX_YOUTUBE_SEARCHES = 6;
const TIMEOUT_MS = 20_000;
const BASE = "https://www.googleapis.com/youtube/v3";

export class YouTubeKeyMissingError extends Error {
  constructor() {
    super("YOUTUBE_API_KEY is not set. Create a free key in Google Cloud (YouTube Data API v3, no billing) and add it to .env.local and Vercel.");
  }
}
/** Quota used up or the key was refused. Never retried with another key or a paid source. */
export class YouTubeLimitError extends Error {}

export interface Video {
  id: string;
  title: string;
  channel: string;
  publishedAt: string;
  views: number | null;
  keyword: string;
}

async function get(path: string, params: Record<string, string>): Promise<unknown> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new YouTubeKeyMissingError();
  const url = `${BASE}/${path}?${new URLSearchParams({ ...params, key })}`;
  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (err) {
    throw new Error(err instanceof Error && err.name === "TimeoutError" ? `YouTube didn't answer within ${TIMEOUT_MS / 1000} s.` : `Couldn't reach YouTube: ${err instanceof Error ? err.message : err}`);
  }
  const body = (await res.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[] } };
  if (!res.ok) {
    const reason = body.error?.errors?.[0]?.reason ?? "";
    const msg = (body.error?.message ?? `HTTP ${res.status}`).replace(/<[^>]+>/g, "").slice(0, 200);
    if (/quota|rateLimit/i.test(reason)) throw new YouTubeLimitError("YouTube's free daily quota is used up (resets at midnight Pacific time). Try again tomorrow.");
    if (res.status === 400 || res.status === 403) throw new YouTubeLimitError(`YouTube refused the request: ${msg}. Check YOUTUBE_API_KEY and that YouTube Data API v3 is enabled.`);
    throw new Error(`YouTube request failed: ${msg}`);
  }
  return body;
}

interface SearchResponse {
  items?: { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; publishedAt?: string } }[];
}
interface VideosResponse {
  items?: { id?: string; statistics?: { viewCount?: string } }[];
}

/** YouTube's titles come HTML-escaped. */
const unescape = (s: string) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Recent US videos for one keyword (published in the last `days`), by relevance. 100 units. */
export async function searchVideos(keyword: string, now: Date, days = 180, max = 10): Promise<Video[]> {
  const publishedAfter = new Date(now.getTime() - days * 86_400_000).toISOString().replace(/\.\d+Z$/, "Z");
  const data = (await get("search", {
    part: "snippet",
    q: keyword,
    type: "video",
    regionCode: "US",
    relevanceLanguage: "en",
    order: "relevance",
    publishedAfter,
    maxResults: String(max),
  })) as SearchResponse;
  return (data.items ?? [])
    .filter((i) => i.id?.videoId && i.snippet?.title)
    .map((i) => ({
      id: i.id!.videoId!,
      title: unescape(i.snippet!.title!),
      channel: unescape(i.snippet!.channelTitle ?? ""),
      publishedAt: (i.snippet!.publishedAt ?? "").slice(0, 10),
      views: null,
      keyword,
    }));
}

/** View counts for up to 50 videos in one call. 1 unit. */
export async function addViews(videos: Video[]): Promise<Video[]> {
  const ids = [...new Set(videos.map((v) => v.id))].slice(0, 50);
  if (!ids.length) return videos;
  const data = (await get("videos", { part: "statistics", id: ids.join(","), maxResults: "50" })) as VideosResponse;
  const views = new Map((data.items ?? []).map((i) => [i.id, i.statistics?.viewCount ? Number(i.statistics.viewCount) : null]));
  return videos.map((v) => ({ ...v, views: views.get(v.id) ?? null }));
}

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;

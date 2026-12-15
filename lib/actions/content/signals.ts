/**
 * Content Engine signals: what US buyers search, ask and watch, turned into one
 * shape. Pure: the run fetches, these functions only read what came back.
 */
import { FIXED_KEYWORDS } from "../mention-gaps/keywords";
import type { Thread } from "../community/types";
import { readSignal } from "./topics";
import type { Signal } from "./types";
import { videoUrl, type Video } from "./youtube";

/** Google searches per run (Serper free credits): the Mention Gap buyer keywords. */
export const MAX_GOOGLE_SEARCHES = 12;
export const GOOGLE_KEYWORDS = FIXED_KEYWORDS.slice(0, MAX_GOOGLE_SEARCHES);

/** YouTube searches per run (100 quota units each). */
export const YOUTUBE_KEYWORDS = [
  "best email finder tool",
  "Apollo.io alternative",
  "how to find someone's phone number for sales",
  "ZoomInfo vs Apollo",
  "find email address from LinkedIn",
  "B2B lead generation tools",
];

type Raw = Omit<Signal, "competitors" | "aeroleads" | "topicKey">;

export function googleSignals(keyword: string, boxes: { peopleAlsoAsk: { question: string; link: string | null }[]; relatedSearches: string[] }): Raw[] {
  return [
    ...boxes.peopleAlsoAsk.map((p) => ({ source: "google_paa" as const, text: p.question, url: p.link, keyword, publishedAt: null, metric: null, where: null })),
    ...boxes.relatedSearches.map((q) => ({ source: "google_related" as const, text: q, url: null, keyword, publishedAt: null, metric: null, where: null })),
  ];
}

export function youtubeSignals(videos: Video[]): Raw[] {
  return videos.map((v) => ({ source: "youtube" as const, text: v.title, url: videoUrl(v.id), keyword: v.keyword, publishedAt: v.publishedAt || null, metric: v.views, where: v.channel || null }));
}

/** Community Radar threads (latest run). Threads with no buying intent are left out. */
export function communitySignals(threads: Thread[]): Raw[] {
  return threads
    .filter((t) => t.intent !== "other")
    .map((t) => ({ source: "community" as const, text: t.title, url: t.url, keyword: null, publishedAt: t.postedAt, metric: t.comments, where: t.community ?? (t.platform === "quora" ? "Quora" : "Reddit") }));
}

/** The radar's gap questions: prompts where AI answers named competitors and not AeroLeads. */
export function gapSignals(questions: string[]): Raw[] {
  return questions.map((q) => ({ source: "radar_gap" as const, text: q, url: null, keyword: null, publishedAt: null, metric: null, where: null }));
}

/** Reads every raw signal, drops exact repeats within a source, and keeps the on-topic ones. */
export function collectSignals(raw: Raw[]): { signals: Signal[]; seen: number } {
  const seen = new Set<string>();
  const signals: Signal[] = [];
  for (const r of raw) {
    const text = r.text.replace(/\s+/g, " ").trim();
    const k = `${r.source}:${text.toLowerCase()}`;
    if (!text || seen.has(k)) continue;
    seen.add(k);
    const s = readSignal({ ...r, text });
    if (s.topicKey) signals.push(s);
  }
  return { signals, seen: seen.size };
}

/** Content Engine (Radar Actions module 4): domain types. Keep in sync with migration 0009. */
import type { Brand } from "../../types";
import type { AeroFact } from "../mention-gaps/types";

/** Where a signal came from. Google = "People also ask" and related searches (Serper, US). */
export type SignalSource = "google_paa" | "google_related" | "youtube" | "community" | "radar_gap";
export const SIGNAL_SOURCES: SignalSource[] = ["google_paa", "google_related", "youtube", "community", "radar_gap"];

/** One thing people search, ask or watch. Real data only: text as the source returned it. */
export interface Signal {
  source: SignalSource;
  text: string;
  /** Video, thread or answer link when the source gives one. */
  url: string | null;
  /** The buyer keyword that found it (Google, YouTube), or null. */
  keyword: string | null;
  /** ISO date (YYYY-MM-DD) when the source gives one. */
  publishedAt: string | null;
  /** YouTube views or thread comments, when known. */
  metric: number | null;
  /** YouTube channel or Reddit community. */
  where: string | null;
  competitors: Brand[];
  aeroleads: boolean;
  /** Topic it was grouped into; null when it's off-topic. */
  topicKey: string | null;
}

export type TopicKind = "alternative" | "comparison" | "best" | "free" | "pricing" | "accuracy" | "how_to" | "general";
export const TOPIC_KINDS: TopicKind[] = ["alternative", "comparison", "best", "free", "pricing", "accuracy", "how_to", "general"];

/** What the person needs, when no tool is named. */
export type Need = "email" | "phone" | "linkedin" | "recruiting" | "database" | "leads" | "verification";

export interface ScoreParts {
  /** Distinct sources (of 5) that raise the topic. Max 30. */
  sources: number;
  /** Number of signals. Max 20. */
  volume: number;
  /** Newest dated signal; Google's live boxes count as current. Max 20. */
  recency: number;
  /** Distinct competitors named. Max 15. */
  competitors: number;
  /** No signal names AeroLeads. 15 or 0. */
  aeroleadsMissing: number;
}

export interface Topic {
  key: string;
  kind: TopicKind;
  /** Tool(s) or need the topic is about, e.g. "Apollo", "Apollo|ZoomInfo", "phone". */
  subject: string;
  label: string;
  signalCount: number;
  sources: SignalSource[];
  competitors: Brand[];
  aeroleadsMissing: boolean;
  newest: string | null;
  /** Up to 5 example signal texts, most telling first. */
  examples: string[];
  parts: ScoreParts;
  /** Sum of parts, 0–100. */
  base: number;
  /** Learned weight for this topic kind (1 when there are no results yet). */
  weight: number;
  /** round(base × weight). */
  score: number;
  /** 1..TOP_TOPICS for the drafted topics, else null. */
  rank: number | null;
}

export type DraftFormat = "linkedin" | "youtube" | "blog" | "reddit";
export const DRAFT_FORMATS: DraftFormat[] = ["linkedin", "youtube", "blog", "reddit"];

export interface QualityParts {
  hook: number;
  specificity: number;
  facts: number;
  cta: number;
}

/** Admin only. One draft for one topic and format. Nothing is posted automatically. */
export interface ContentDraft {
  /** Database id, or a local id ("topicKey|format") before upload. */
  id: string;
  topicKey: string;
  format: DraftFormat;
  /** The format's fields (post, title, thumbnail, script, outline, reply, ...). */
  fields: Record<string, string>;
  factIds: string[];
  quality: number | null;
  qualityParts: QualityParts | null;
  model: string | null;
  status: "none" | "ok" | "rejected" | "skipped";
  note: string | null;
  /** Human review: pending → approved / rejected → published. */
  review: "pending" | "approved" | "rejected" | "published";
  edited: boolean;
  scheduledFor: string | null;
  publishedAt: string | null;
  publishedUrl: string | null;
  views: number | null;
  clicks: number | null;
  signups: number | null;
}

/** Learned multiplier for one topic kind or one format, with its evidence. */
export interface Weight {
  key: string;
  weight: number;
  /** Published pieces with results behind it. */
  n: number;
  /** Result rate of the group and of all results, (clicks + 5 × signups) / views. */
  rate: number | null;
  overall: number | null;
  reason: string;
}

export interface Weights {
  kinds: Weight[];
  formats: Weight[];
  /** Published pieces with results across all runs. */
  results: number;
}

export interface ContentRunMeta {
  id: string;
  status: "searching" | "drafting" | "done" | "error";
  source: "cli" | "admin" | "schedule";
  startedAt: string;
  finishedAt: string | null;
  keywords: string[];
  googleSearches: number;
  youtubeSearches: number;
  signalsSeen: number;
  weights: Weights;
  facts: AeroFact[];
  factsFrom: string | null;
  log: string[];
  error: string | null;
}

export interface ContentResult {
  meta: ContentRunMeta;
  signals: Signal[];
  topics: Topic[];
}

/** Admin only: an approved or published draft with its topic, for the calendar. */
export interface CalendarItem {
  draft: ContentDraft;
  topicLabel: string;
  runId: string;
}

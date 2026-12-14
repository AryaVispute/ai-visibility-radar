/** Community Radar (Radar Actions module 3): domain types. Keep in sync with migration 0008. */
import type { Brand } from "../../types";
import type { AeroFact } from "../mention-gaps/types";

export type Platform = "reddit" | "quora";
export type Intent = "recommendation" | "comparison" | "complaint" | "other";

export interface CommunityQuery {
  text: string;
  platform: Platform;
}

/** One thread as Google's search result shows it. Reddit and Quora pages are never fetched. */
export interface Thread {
  /** Direct thread URL, or Google's redirect link when Google gave only that (a person can open it; the tool never follows it). */
  url: string;
  platform: Platform;
  /** "r/sales" when the URL shows it; null for Quora and redirect links. */
  community: string | null;
  title: string;
  snippet: string;
  /** ISO date (YYYY-MM-DD) when Google shows one, else null. */
  postedAt: string | null;
  /** What Google showed: an exact date, or the search window ("past 6 months"). */
  dateText: string;
  /** Comment count Google shows for forum results ("10+ comments" → 10), when shown. */
  comments: number | null;
  queries: string[];
  bestPosition: number;
  /** Tracked competitors named in the title or snippet. */
  competitors: Brand[];
  aeroleadsNamed: boolean;
  intent: Intent;
  score: number;
  /** 1..20 for the top threads, else null. */
  rank: number | null;
}

/** Admin only: the reply draft. Never posted automatically. */
export interface ThreadDraft {
  url: string;
  reply: string | null;
  factIds: string[];
  mentionsAeroLeads: boolean;
  model: string | null;
  status: "none" | "ok" | "rejected" | "skipped";
  note: string | null;
}

export interface CommunityRunMeta {
  id: string;
  status: "searching" | "drafting" | "done" | "error";
  source: "cli" | "admin";
  startedAt: string;
  finishedAt: string | null;
  searchProvider: "serper";
  /** Google time filter label, e.g. "past 6 months". */
  recency: string;
  queries: CommunityQuery[];
  queriesUsed: number;
  resultsSeen: number;
  excluded: { url: string; reason: string }[];
  /** AeroLeads facts reused from the latest Mention Gap run (quoted from aeroleads.com). */
  facts: AeroFact[];
  /** Which Mention Gap run the facts came from. */
  factsFrom: string | null;
  log: string[];
  error: string | null;
}

export interface CommunityResult {
  meta: CommunityRunMeta;
  threads: Thread[];
}

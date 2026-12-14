/** Mention Gap Finder (Radar Actions module 2): domain types. Keep in sync with migration 0007. */
import type { Brand } from "../../types";

export type PageType = "listicle" | "comparison" | "review" | "directory" | "other";
export type FetchStatus = "pending" | "ok" | "blocked_robots" | "challenged" | "http_error" | "error" | "not_html";

export interface Keyword {
  text: string;
  /** fixed: our US buyer list. gap: a radar question where competitors were recommended and AeroLeads wasn't. */
  source: "fixed" | "gap";
}

export interface SearchHit {
  keyword: string;
  position: number;
  url: string;
  title: string;
  snippet: string;
}

/** One unique result URL with what the page showed. Public: no author or contact. */
export interface GapPage {
  url: string;
  host: string;
  searchTitle: string;
  /** Keywords it ranked for, best position first. */
  keywords: string[];
  bestPosition: number;
  fetchStatus: FetchStatus;
  httpStatus: number | null;
  finalUrl: string | null;
  title: string | null;
  pageType: PageType | null;
  wordCount: number | null;
  /** Tracked competitors found (exact brand casing in the text, or a link to their own site). */
  competitors: Brand[];
  aeroleadsPresent: boolean;
  /** The site is another sales-tool company listing its own product (heuristic). */
  vendorBlog: boolean;
  score: number | null;
  /** 1..20 for the top opportunities, else null. */
  rank: number | null;
  error: string | null;
}

/** Published-on-the-page contact details and the pitch. Admin only: never in the public snapshot or public tables. */
export interface GapPrivate {
  url: string;
  author: string | null;
  /** Where the author name came from (meta author, JSON-LD, byline). */
  authorSource: string | null;
  contactUrl: string | null;
  writeForUsUrl: string | null;
  pitchSubject: string | null;
  pitchBody: string | null;
  pitchFactIds: string[];
  pitchModel: string | null;
  pitchStatus: "none" | "ok" | "rejected" | "skipped";
  pitchNote: string | null;
}

export interface AeroFact {
  id: string;
  text: string;
  sourceUrl: string;
}

export interface GapRunMeta {
  id: string;
  status: "searching" | "fetching" | "pitching" | "done" | "error";
  source: "cli" | "admin";
  startedAt: string;
  finishedAt: string | null;
  searchProvider: "serper";
  keywords: Keyword[];
  queriesUsed: number;
  resultsSeen: number;
  /** Results dropped before fetching: vendor sites, communities, duplicates beyond the cap. */
  excluded: { url: string; reason: string }[];
  facts: AeroFact[];
  userAgent: string;
  error: string | null;
}

export interface GapResult {
  meta: GapRunMeta;
  pages: GapPage[];
}

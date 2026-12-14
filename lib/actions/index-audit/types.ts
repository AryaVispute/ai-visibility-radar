/** Index Health Audit: domain types (camelCase). Keep in sync with migration 0006. */

export type CheckStatus = "pending" | "done" | "error" | "challenged" | "blocked_robots";
export type CanonicalKind = "self" | "other" | "missing";
export type AuditStatus = "checking" | "done" | "error";

export interface RedirectHop {
  url: string;
  status: number;
}

/** One sitemap section (a top-level child of the sitemap index, or a sitemap listed in robots.txt). */
export interface SitemapSection {
  name: string;
  url: string;
  /** Leaf sitemap files the section lists. */
  filesListed: number;
  /** Leaf files actually read (capped, spread first / middle / last). */
  filesRead: number;
  /** URLs in the files read: exact. */
  urlsInFilesRead: number;
  /** URLs in each file read, in sitemap order (the last one is the section's last file). */
  fileUrlCounts?: number[];
  /** See estimateUrls(): exact when every file was read. */
  estimatedUrls: number;
  exact: boolean;
  /** URLs kept in the stored pool (capped per section). */
  urlsStored: number;
  /** Stored URLs that robots.txt disallows for our crawler. */
  robotsBlocked: number;
  sampled: number;
}

export interface RobotsSummary {
  url: string;
  fetched: boolean;
  status: number | null;
  /** Crawl-delay (seconds) for the group that applies to our user agent. */
  crawlDelay: number | null;
  /** Sitemap: lines. */
  sitemaps: string[];
  /** Number of Allow / Disallow rules in the group that applies to us. */
  rules: number;
  /** The robots.txt text read (capped at 100 KB), for the AI crawler panel. */
  text?: string | null;
}

export interface PoolUrl {
  url: string;
  section: string;
  sitemapFile: string;
  lastmod: string | null;
  robotsAllowed: boolean;
  /** Position in the sample (0-based) or null when not sampled. */
  sampleRank: number | null;
}

/** Facts read from one page fetch. Content fields are null when the page couldn't be read. */
export interface PageCheck {
  url: string;
  section: string;
  status: CheckStatus;
  httpStatus: number | null;
  redirectChain: RedirectHop[];
  finalUrl: string | null;
  /** Time to response headers of the final hop, in ms. */
  responseMs: number | null;
  xRobotsTag: string | null;
  metaRobots: string | null;
  noindex: boolean;
  canonical: string | null;
  canonicalKind: CanonicalKind | null;
  title: string | null;
  metaDescription: string | null;
  h1: string | null;
  h1Count: number | null;
  wordCount: number | null;
  internalLinks: number | null;
  /** MinHash signature of the main text (5-word shingles). Not shown or exported. */
  fingerprint: number[] | null;
  error: string | null;
  checkedAt: string | null;
}

/** A checked page after cross-page analysis. */
export interface AuditedPage extends Omit<PageCheck, "fingerprint"> {
  sampleRank: number;
  issues: IssueCode[];
  /** Most similar other page in the same section, when near-duplicate. */
  similarUrl: string | null;
  similarity: number | null;
}

export type IssueCode =
  | "challenged"
  | "robots_blocked"
  | "fetch_error"
  | "non_200"
  | "noindex"
  | "canonical_other"
  | "redirect_chain"
  | "redirect"
  | "thin_content"
  | "near_duplicate"
  | "duplicate_title"
  | "duplicate_description"
  | "canonical_missing"
  | "slow"
  | "missing_title"
  | "missing_description"
  | "missing_h1";

export interface AuditMeta {
  id: string;
  site: string;
  sitemapUrl: string;
  userAgent: string;
  status: AuditStatus;
  source: "cli" | "admin";
  startedAt: string;
  finishedAt: string | null;
  sampleTarget: number;
  robots: RobotsSummary;
  sections: SitemapSection[];
  error: string | null;
  /** What the audit did, one line per step (migration 0008). */
  log?: string[];
}

/** Everything the page needs: meta plus the sampled pages. */
export interface AuditResult {
  meta: AuditMeta;
  pages: AuditedPage[];
}

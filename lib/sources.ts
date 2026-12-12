/** What kind of page a cited URL is, and whether it lists AeroLeads. */
import { domainOf } from "./metrics";

export type SourceKind = "listicle" | "review-directory" | "community" | "vendor" | "other";

export interface SourceMeta {
  url: string;
  title: string;
  kind: SourceKind;
  /** null when unknown or not applicable (vendor pages). */
  listsAeroLeads: boolean | null;
}

const REVIEW_DIRECTORIES = ["g2.com", "capterra.com", "trustradius.com", "getapp.com", "softwareadvice.com", "trustpilot.com", "gartner.com"];
const COMMUNITIES = ["reddit.com", "quora.com", "news.ycombinator.com", "indiehackers.com", "stackexchange.com", "linkedin.com"];
const VENDORS = ["aeroleads.com", "apollo.io", "hunter.io", "lusha.com", "snov.io", "rocketreach.co", "kaspr.io", "zoominfo.com"];
const LISTICLE_PATH = /(best|top-?\d*|alternatives?|vs|versus|compare|comparison|tools|review)/i;

function matches(domain: string, list: string[]) {
  return list.some((d) => domain === d || domain.endsWith(`.${d}`));
}

/** Classifies a URL by domain and path. Used when no curated catalog entry exists. */
export function classifyUrl(url: string): SourceMeta {
  const domain = domainOf(url);
  let path = "";
  try {
    path = new URL(url).pathname;
  } catch {
    // keep empty path for malformed URLs
  }
  const kind: SourceKind = matches(domain, VENDORS)
    ? "vendor"
    : matches(domain, REVIEW_DIRECTORIES)
      ? "review-directory"
      : matches(domain, COMMUNITIES)
        ? "community"
        : LISTICLE_PATH.test(path)
          ? "listicle"
          : "other";
  const title = path && path !== "/" ? `${domain}${path.replace(/\/$/, "")}` : domain;
  return { url, title, kind, listsAeroLeads: null };
}

/** Listicles and review directories are worth pitching for inclusion. */
export function isOutreachKind(kind: SourceKind): boolean {
  return kind === "listicle" || kind === "review-directory";
}

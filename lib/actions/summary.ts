/**
 * Headline numbers for Radar Actions (home, growth plan, landing page), all
 * computed from the modules' stored results. Pure: callers load the data.
 */
import { OWN_BRAND } from "../types";
import type { CommunityResult, Thread } from "./community/types";
import { buildCommunityReport } from "./community/report";
import { buildContentReport } from "./content/report";
import type { ContentResult, Topic } from "./content/types";
import { aiCrawlerAccess } from "./index-audit/ai-crawlers";
import { buildReport } from "./index-audit/issues";
import { isAllowed, parseRobots } from "./index-audit/robots";
import type { AuditResult } from "./index-audit/types";
import { buildGapReport } from "./mention-gaps/report";
import type { GapResult } from "./mention-gaps/types";

/** Sitemap sections of generated pages (people, companies, lists); everything but the marketing sitemap. */
export const isProgrammaticSection = (section: string) => !/marketing/i.test(section);

export interface ActionsSummary {
  audit: {
    date: string;
    sampled: number;
    challenged: number;
    /** Generated pages (programmatic sections) sampled, and how many got a bot challenge. */
    programmatic: number;
    programmaticChallenged: number;
    readable: number;
    /** robots.txt verdict for Googlebot on a sampled programmatic URL (robots only: Cloudflare's answer to the real Googlebot can't be tested from outside). */
    googlebotAllowed: boolean | null;
    aiAllowed: string[];
    aiBlocked: string[];
  };
  gaps: {
    date: string;
    searches: number;
    readable: number;
    withCompetitors: number;
    missing: number;
    missingIndependent: number;
    missingVendor: number;
    withAeroLeads: number;
    topCompetitor: { brand: string; pages: number } | null;
    /** Best-ranked independent (non-vendor) opportunities. */
    top: { title: string; url: string; host: string; vendor: boolean }[];
  };
  community: {
    date: string;
    searches: number;
    threads: number;
    buying: number;
    aeroleadsNamed: number;
    topCompetitor: { brand: string; threads: number } | null;
    top: Thread[];
  };
  content: {
    date: string;
    googleSearches: number;
    youtubeSearches: number;
    signals: number;
    topics: number;
    aeroleadsNamed: number;
    /** Today's 5 best content ideas. */
    top: Topic[];
  };
}

export function summarizeActions(audit: AuditResult, gaps: GapResult, community: CommunityResult, content: ContentResult): ActionsSummary {
  const ar = buildReport(audit.pages);
  const prog = audit.pages.filter((p) => isProgrammaticSection(p.section));
  const robotsText = audit.meta.robots.text ?? null;
  const robots = robotsText ? parseRobots(robotsText) : null;
  const ai = robots ? aiCrawlerAccess(robots, audit.meta.site) : [];
  const gr = buildGapReport(gaps.pages);
  const cr = buildCommunityReport(community.threads);
  const ct = buildContentReport(content);
  const topGap = gr.brandCounts.find((b) => b.brand !== OWN_BRAND && b.pages > 0) ?? null;
  return {
    audit: {
      date: audit.meta.finishedAt ?? audit.meta.startedAt,
      sampled: ar.sampled,
      challenged: ar.challenged,
      programmatic: prog.length,
      programmaticChallenged: prog.filter((p) => p.status === "challenged").length,
      readable: ar.readable,
      googlebotAllowed: robots && prog[0] ? isAllowed(robots, "Googlebot", prog[0].url) : null,
      aiAllowed: ai.filter((a) => a.status === "allowed" || (a.status === "not_mentioned" && a.fallbackAllowed)).map((a) => a.agent),
      aiBlocked: ai.filter((a) => a.status === "blocked").map((a) => a.agent),
    },
    gaps: {
      date: gaps.meta.finishedAt ?? gaps.meta.startedAt,
      searches: gaps.meta.queriesUsed,
      readable: gr.readable,
      withCompetitors: gr.withCompetitors,
      missing: gr.missing,
      missingIndependent: gr.missingIndependent,
      missingVendor: gr.missingVendor,
      withAeroLeads: gr.withAeroLeads,
      topCompetitor: topGap,
      top: gr.opportunities.filter((p) => !p.vendorBlog).slice(0, 3).map((p) => ({ title: p.title ?? p.searchTitle, url: p.finalUrl ?? p.url, host: p.host, vendor: p.vendorBlog })),
    },
    community: {
      date: community.meta.finishedAt ?? community.meta.startedAt,
      searches: community.meta.queriesUsed,
      threads: cr.threads,
      buying: cr.buying,
      aeroleadsNamed: cr.aeroleadsNamed,
      topCompetitor: cr.competitorCounts.find((c) => c.threads > 0) ?? null,
      top: cr.top.slice(0, 3),
    },
    content: {
      date: content.meta.finishedAt ?? content.meta.startedAt,
      googleSearches: content.meta.googleSearches,
      youtubeSearches: content.meta.youtubeSearches,
      signals: ct.signals,
      topics: ct.topics,
      aeroleadsNamed: ct.aeroleadsNamed,
      top: ct.top,
    },
  };
}

/** Loads every module's latest result and the radar's headline share, for the Actions home, growth plan and landing page. */
import "server-only";
import { getDashboardStats, getRunDetail } from "../data";
import { pickExcerpts } from "./excerpts";
import { getCommunity } from "./community/read";
import { getContent } from "./content/read";
import { getIndexAudit } from "./index-audit/read";
import { getMentionGaps } from "./mention-gaps/read";
import { summarizeActions } from "./summary";

/** The three modules' headline numbers only (no radar data): for the landing page, which loads radar stats itself. */
export async function getActionsSummary() {
  const [audit, gaps, community, content] = await Promise.all([getIndexAudit(), getMentionGaps(), getCommunity(), getContent()]);
  return summarizeActions(audit.result, gaps.result, community.result, content.result);
}

export async function getActionsOverview() {
  const [audit, gaps, community, content, stats] = await Promise.all([getIndexAudit(), getMentionGaps(), getCommunity(), getContent(), getDashboardStats()]);
  return {
    summary: summarizeActions(audit.result, gaps.result, community.result, content.result),
    /** AeroLeads' share of AI recommendations in the latest official run (null before any run). */
    share: stats ? { value: stats.ownShare.value, n: stats.ownShare.n, runLabel: stats.run.label } : null,
  };
}

/** Short lines from the latest radar run in which a model recommends a competitor (empty before any run). */
export async function getAnswerExcerpts() {
  const stats = await getDashboardStats();
  return stats ? pickExcerpts(await getRunDetail(stats.run.id)) : [];
}

/** Loads every module's latest result and the radar's headline share, for the Actions home, growth plan and landing page. */
import "server-only";
import { getDashboardStats } from "../data";
import { getCommunity } from "./community/read";
import { getIndexAudit } from "./index-audit/read";
import { getMentionGaps } from "./mention-gaps/read";
import { summarizeActions } from "./summary";

/** The three modules' headline numbers only (no radar data): for the landing page, which loads radar stats itself. */
export async function getActionsSummary() {
  const [audit, gaps, community] = await Promise.all([getIndexAudit(), getMentionGaps(), getCommunity()]);
  return summarizeActions(audit.result, gaps.result, community.result);
}

export async function getActionsOverview() {
  const [audit, gaps, community, stats] = await Promise.all([getIndexAudit(), getMentionGaps(), getCommunity(), getDashboardStats()]);
  return {
    summary: summarizeActions(audit.result, gaps.result, community.result),
    /** AeroLeads' share of AI recommendations in the latest official run (null before any run). */
    share: stats ? { value: stats.ownShare.value, n: stats.ownShare.n, runLabel: stats.run.label } : null,
  };
}

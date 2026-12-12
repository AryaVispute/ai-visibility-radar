/**
 * npm run readme:results — renders the README's "Key results" block from live
 * Supabase data, using the same placeholders as content/findings.md, so no
 * number in the README is typed by hand. Rewrites the text between
 * <!-- results:start --> and <!-- results:end -->.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { freshSnapshot } from "../lib/data/supabase";
import { buildDashboardStats, buildGapList, buildInsights, buildReviewSummary, buildShareOfVoice, buildSourceComparison } from "../lib/data/views";
import { fillPlaceholders, type FindingsData } from "../lib/findings/placeholders";

const TEMPLATE = `_Snapshot of the run of {{run.date}} ({{run.models}} models, {{n.responses}} analyzed answers). The [live report](/report) is always current._

| Metric | Value |
|---|---|
| AeroLeads share of voice (of {{n.recommendations}} recommendations) | {{sov.AeroLeads}} |
| AeroLeads rank among tracked brands | {{rank.AeroLeads}} |
| Leader | {{sov.leader}} ({{sov.leaderShare}}) |
| Answers recommending AeroLeads | {{rate.recommend.AeroLeads}} |
| Average position when recommended (n = {{position.n}}) | {{position.AeroLeads}} |
| Prompts with a gap (two or more competitors, no AeroLeads) | {{gaps.count}} of {{n.prompts}} |
| Biggest gap | {{gaps.top1.prompt}}: {{gaps.top1.missing}} answers, won by {{gaps.top1.winners}} |
| Untracked tools recommended | {{discovered.count}} (top: {{discovered.list}}) |
| Answers cut off at the output cap | {{n.truncated}} |
| Extraction hand-check ({{accuracy.n}} answers) | {{accuracy.precision}} precision, {{accuracy.recall}} recall |`;

async function main() {
  const s = await freshSnapshot();
  const stats = buildDashboardStats(s, {});
  const sov = buildShareOfVoice(s, {});
  const gaps = buildGapList(s, {});
  const insights = buildInsights(s, {});
  if (!stats || !sov || !gaps || !insights) throw new Error("No analyzed run yet. Run and analyze one first.");
  const inRun = new Set(stats.run.modelIds);
  const data: FindingsData = {
    stats, sov, gaps, insights,
    review: buildReviewSummary(s),
    comparison: buildSourceComparison(s, {}),
    models: s.models.filter((m) => inRun.has(m.id)).map((m) => m.displayName),
  };
  const block = fillPlaceholders(TEMPLATE, data);
  const readme = readFileSync("README.md", "utf8");
  const next = readme.replace(/(<!-- results:start -->)[\s\S]*?(<!-- results:end -->)/, `$1\n${block}\n$2`);
  if (next === readme && !readme.includes("<!-- results:start -->")) throw new Error("README.md has no <!-- results:start --> marker.");
  writeFileSync("README.md", next);
  console.log(`README results updated from the run of ${stats.run.startedAt.slice(0, 10)}${stats.run.isPilot ? " (pilot)" : ""}.`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

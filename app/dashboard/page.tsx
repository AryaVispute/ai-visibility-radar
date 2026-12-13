import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { BrandModelHeatmap } from "@/components/charts/brand-model-heatmap";
import { ShareOfVoiceBar } from "@/components/charts/share-of-voice-bar";
import { TrendLine } from "@/components/charts/trend-line";
import { Filters } from "@/components/dashboard/filters";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { SourceComparisonTable } from "@/components/dashboard/source-comparison";
import { StatCard } from "@/components/dashboard/stat-card";
import { SampleSize } from "@/components/shared/sample-size";
import { EmptyState } from "@/components/shared/empty-state";
import { NoRunsYet } from "@/components/shared/no-runs";
import { GapList } from "@/components/shared/gap-list";
import { Button } from "@/components/ui/button";
import { getBrandModelMatrix, getDashboardStats, getFilterOptions, getGapList, getShareOfVoice, getSourceComparison, getTrend } from "@/lib/data";
import { formatDate, modelName, ordinalPosition, pct, pctOrDash, pts } from "@/lib/format";
import { filterQuery, parseFilter } from "@/lib/search-params";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const filter = parseFilter(await searchParams);
  const [options, stats, sov, matrix, gaps, trend, comparison] = await Promise.all([
    getFilterOptions(filter),
    getDashboardStats(filter),
    getShareOfVoice(filter),
    getBrandModelMatrix(filter),
    getGapList(filter),
    getTrend({ modelId: filter.modelId, includeManual: filter.includeManual }),
    getSourceComparison(filter),
  ]);

  if (!stats || !options || !sov || !matrix || !gaps) {
    return (
      <div className="space-y-8">
        <PageHeader title="Overview" description="How often AI models recommend AeroLeads when buyers ask which tool to use." />
        <NoRunsYet />
      </div>
    );
  }

  const scope = stats.model ? modelName(stats.model) : `all ${stats.modelCount} models`;
  const query = filterQuery(filter);
  const sampleNote = stats.includeManual
    ? stats.manualCount > 0
      ? `${stats.manualCount} of ${stats.responseCount} answers are manual samples from free web apps.`
      : null
    : "API answers only. Manual samples from free web apps are kept apart; switch them on to include them.";

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        description={`How often AI models recommend AeroLeads when buyers ask which tool to use. Run of ${formatDate(stats.run.startedAt)}, ${scope}, ${stats.responseCount} analyzed answers.`}
        actions={<Filters basePath="/dashboard" {...options} />}
      />

      {stats.responseCount === 0 ? (
        <EmptyState icon={SearchX} title="No answers for this selection" description="This run has no responses for the selected model. Pick another run or show all models." />
      ) : (
        <>
          <DataNotes stats={stats} sampleNote={sampleNote} />

          <section aria-label="Headline numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="AeroLeads share of voice"
              value={pctOrDash(stats.ownShare.value)}
              detail={
                <>
                  Of all recommendations of tracked brands. {stats.ownShareDelta === null ? "First run." : `${pts(stats.ownShareDelta)} vs previous run.`}
                  <br />
                  <SampleSize n={stats.ownShare.n} unit="recommendations" />
                </>
              }
            />
            <StatCard
              label="Average position when recommended"
              value={ordinalPosition(stats.avgPosition.value)}
              detail={
                <>
                  1 means recommended first.
                  <br />
                  <SampleSize n={stats.avgPosition.n} unit="recommendations" />
                </>
              }
            />
            <StatCard
              label="Prompts where AeroLeads appears"
              value={
                <>
                  {stats.promptsAppearing}
                  <span className="text-muted-foreground">/{stats.promptsTotal}</span>
                </>
              }
              detail={
                <>
                  In at least one answer from {scope}. Recommended in <span className="num">{pctOrDash(stats.recommendRate.value, 0)}</span> of answers.
                  <br />
                  <SampleSize n={stats.responseCount} unit="answers" />
                </>
              }
            />
            <StatCard
              label="Best and worst model"
              value={stats.bestModel ? pct(stats.bestModel.rate, 0) : "—"}
              detail={
                <>
                  Best: <span className="text-foreground">{stats.bestModel ? modelName(stats.bestModel.model) : null}</span>
                  <br />
                  Worst: <span className="text-foreground">{stats.worstModel ? modelName(stats.worstModel.model) : null}</span>{" "}
                  <span className="num">{stats.worstModel ? pct(stats.worstModel.rate, 0) : ""}</span>
                </>
              }
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <Panel
              id="sov"
              title="Share of voice by brand"
              description={
                <>
                  Each brand&apos;s share of all &ldquo;recommended&rdquo; mentions of tracked brands. Named-only and warned-against mentions don&apos;t count.{" "}
                  <SampleSize n={sov[0]?.n ?? 0} unit="recommendations" />
                </>
              }
            >
              <ShareOfVoiceBar data={sov} />
            </Panel>
            <Panel id="trend" title="AeroLeads across runs" description={`Weekly runs, ${scope}.`}>
              <TrendLine data={trend} />
            </Panel>
          </div>

          <Panel id="matrix" title="Mention rate by brand and model" description="Share of each model's answers that name the brand in any way. The n under each model is its number of analyzed answers.">
            <BrandModelHeatmap data={matrix} />
          </Panel>

          <Panel
            id="gaps"
            title="Gaps"
            description="Prompts where two or more competitors are recommended and AeroLeads is not. Worst first."
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/insights${query}`}>See recommended actions</Link>
              </Button>
            }
          >
            {gaps.length === 0 ? (
              <EmptyState title="No gaps in this selection" description="AeroLeads appears in every answer that recommends competitors." />
            ) : (
              <>
                <GapList items={gaps} runId={stats.run.id} limit={8} />
                {gaps.length > 8 ? (
                  <p className="mt-4 text-sm text-muted-foreground">
                    Showing 8 of <span className="num">{gaps.length}</span> prompts with gaps.{" "}
                    <Link href={`/dashboard/insights${query}`} className="text-foreground underline underline-offset-4">
                      See all in Insights
                    </Link>
                  </p>
                ) : null}
              </>
            )}
          </Panel>

          {comparison && comparison.sharedPrompts > 0 ? (
            <Panel
              id="api-vs-manual"
              title="API models vs manual samples"
              description={
                <>
                  Compared on the <span className="num text-foreground">{comparison.sharedPrompts}</span> prompts answered both ways, so the two groups ask the same
                  questions. Manual samples come from free web apps pasted by hand and are never merged into this view silently.
                </>
              }
            >
              <SourceComparisonTable data={comparison} />
            </Panel>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Truncation, pending analysis and the manual-sample scope, stated before the numbers. */
function DataNotes({ stats, sampleNote }: { stats: NonNullable<Awaited<ReturnType<typeof getDashboardStats>>>; sampleNote: string | null }) {
  const notes = [
    stats.run.isPilot
      ? `${stats.run.label ?? "Pilot run"}: shown because no official run is analyzed yet. Pilot runs are left out of headline numbers and trends once one is.`
      : null,
    sampleNote,
    stats.truncatedCount > 0
      ? `${stats.truncatedCount} of ${stats.responseCount} answers stopped at the output cap and may be missing brands listed late.`
      : null,
    stats.pendingAnalysis > 0 ? `${stats.pendingAnalysis} answers in this run are still waiting for analysis and aren't counted yet.` : null,
  ].filter((n): n is string => n !== null);
  if (notes.length === 0) return null;
  return (
    <ul aria-label="About this data" className="space-y-1 border-l-2 border-foreground pl-4 text-sm text-muted-foreground">
      {notes.map((n) => (
        <li key={n}>{n}</li>
      ))}
    </ul>
  );
}

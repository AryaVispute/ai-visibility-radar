import type { Metadata } from "next";
import Link from "next/link";
import { SearchX } from "lucide-react";
import { BrandModelHeatmap } from "@/components/charts/brand-model-heatmap";
import { ShareOfVoiceBar } from "@/components/charts/share-of-voice-bar";
import { TrendLine } from "@/components/charts/trend-line";
import { Filters } from "@/components/dashboard/filters";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { NoRunsYet } from "@/components/shared/no-runs";
import { GapList } from "@/components/shared/gap-list";
import { Button } from "@/components/ui/button";
import { getBrandModelMatrix, getDashboardStats, getFilterOptions, getGapList, getShareOfVoice, getTrend } from "@/lib/data";
import { formatDate, modelName, ordinalPosition, pct, pts } from "@/lib/format";
import { parseFilter } from "@/lib/search-params";

export const metadata: Metadata = { title: "Overview" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const filter = parseFilter(await searchParams);
  const [options, stats, sov, matrix, gaps, trend] = await Promise.all([
    getFilterOptions(filter),
    getDashboardStats(filter),
    getShareOfVoice(filter),
    getBrandModelMatrix(filter),
    getGapList(filter),
    getTrend({ modelId: filter.modelId }),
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
  const queryString = new URLSearchParams(
    Object.entries({ run: filter.runId, model: filter.modelId }).filter((e): e is [string, string] => !!e[1]),
  ).toString();

  return (
    <div className="space-y-8">
      <PageHeader
        title="Overview"
        description={`How often AI models recommend AeroLeads when buyers ask which tool to use. Run of ${formatDate(stats.run.startedAt)}, ${scope}.`}
        actions={<Filters basePath="/dashboard" {...options} />}
      />

      {stats.responseCount === 0 ? (
        <EmptyState icon={SearchX} title="No answers for this selection" description="This run has no responses for the selected model. Pick another run or show all models." />
      ) : (
        <>
          <section aria-label="Headline numbers" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="AeroLeads share of voice"
              value={pct(stats.ownShare)}
              detail={stats.ownShareDelta === null ? "First run" : `${pts(stats.ownShareDelta)} vs previous run`}
            />
            <StatCard label="Average position when mentioned" value={ordinalPosition(stats.avgPosition)} detail="1 means recommended first" />
            <StatCard
              label="Prompts where AeroLeads appears"
              value={
                <>
                  {stats.promptsAppearing}
                  <span className="text-muted-foreground">/{stats.promptsTotal}</span>
                </>
              }
              detail={`In at least one answer from ${scope}`}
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
            <Panel id="sov" title="Share of voice by brand" description="Each brand's share of all brand mentions in this run.">
              <ShareOfVoiceBar data={sov} />
            </Panel>
            <Panel id="trend" title="AeroLeads across runs" description={`Weekly runs, ${scope}.`}>
              <TrendLine data={trend} />
            </Panel>
          </div>

          <Panel id="matrix" title="Mention rate by brand and model" description="Share of each model's answers that recommend the brand.">
            <BrandModelHeatmap data={matrix} />
          </Panel>

          <Panel
            id="gaps"
            title="Gaps"
            description="Prompts where two or more competitors are recommended and AeroLeads is not. Worst first."
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href={`/dashboard/insights${queryString ? `?${queryString}` : ""}`}>See recommended actions</Link>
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
                    <Link href={`/dashboard/insights${queryString ? `?${queryString}` : ""}`} className="text-foreground underline underline-offset-4">
                      See all in Insights
                    </Link>
                  </p>
                ) : null}
              </>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { Globe } from "lucide-react";
import { DomainTable } from "@/components/dashboard/domain-table";
import { Filters } from "@/components/dashboard/filters";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { RecommendationList } from "@/components/dashboard/recommendation-list";
import { EmptyState } from "@/components/shared/empty-state";
import { NoRunsYet } from "@/components/shared/no-runs";
import { getFilterOptions, getInsights } from "@/lib/data";
import { parseFilter } from "@/lib/search-params";

export const metadata: Metadata = { title: "Insights" };

export default async function InsightsPage({ searchParams }: PageProps<"/dashboard/insights">) {
  const filter = parseFilter(await searchParams);
  const [options, insights] = await Promise.all([getFilterOptions(filter), getInsights(filter)]);
  if (!options || !insights) {
    return (
      <div className="space-y-8">
        <PageHeader title="Insights" description="Where models get their answers, and what to publish or pitch so AeroLeads shows up in them." />
        <NoRunsYet />
      </div>
    );
  }
  const targets = insights.domains.filter((d) => d.outreachTarget && d.missingAeroLeads).length;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Insights"
        description="Where models get their answers, and what to publish or pitch so AeroLeads shows up in them."
        actions={<Filters basePath="/dashboard/insights" {...options} />}
      />

      <Panel
        id="domains"
        title="Top cited domains"
        description={
          insights.domains.length ? (
            <>
              From models with web search. <span className="num text-foreground">{targets}</span> listicle or review domains cite pages that don&apos;t list AeroLeads.
            </>
          ) : undefined
        }
      >
        {insights.domains.length === 0 ? (
          <EmptyState icon={Globe} title="No cited sources" description="The selected model answers from training data and doesn't cite URLs. Choose a model with web search, or all models." />
        ) : (
          <DomainTable domains={insights.domains} runId={options.selectedRunId} />
        )}
      </Panel>

      <section aria-labelledby="actions-title" className="space-y-5">
        <div className="space-y-1">
          <h2 id="actions-title" className="font-semibold tracking-tight">
            Recommended actions
          </h2>
          <p className="text-sm text-muted-foreground">One action per gap, worst gaps first. Each links to the answers and sources behind it.</p>
        </div>
        {insights.recommendations.length === 0 ? (
          <EmptyState title="No gaps to act on" description="AeroLeads appears wherever competitors are recommended in this selection." />
        ) : (
          <RecommendationList items={insights.recommendations} />
        )}
      </section>
    </div>
  );
}

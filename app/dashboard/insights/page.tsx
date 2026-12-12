import type { Metadata } from "next";
import { Globe, Lightbulb } from "lucide-react";
import { DomainTable } from "@/components/dashboard/domain-table";
import { Filters } from "@/components/dashboard/filters";
import { InsightGroups } from "@/components/dashboard/insight-groups";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { EmptyState } from "@/components/shared/empty-state";
import { NoRunsYet } from "@/components/shared/no-runs";
import { getFilterOptions, getInsights, getPrompts } from "@/lib/data";
import { parseFilter } from "@/lib/search-params";

export const metadata: Metadata = { title: "Insights" };

const DESCRIPTION = "What to publish or pitch so AeroLeads shows up in AI answers, grouped by kind and most urgent first. Every card links to its evidence.";

export default async function InsightsPage({ searchParams }: PageProps<"/dashboard/insights">) {
  const filter = parseFilter(await searchParams);
  const [options, insights, prompts] = await Promise.all([getFilterOptions(filter), getInsights(filter), getPrompts()]);
  if (!options || !insights) {
    return (
      <div className="space-y-8">
        <PageHeader title="Insights" description={DESCRIPTION} />
        <NoRunsYet />
      </div>
    );
  }
  const ideas = insights.cards.filter((c) => c.source === "llm").length;
  const status = insights.generated
    ? `Generated for this run: ${insights.cards.length} cards, ${ideas} of them free-model suggestions with checked evidence.`
    : "Computed from the answers in this selection. Free-model ideas appear after insights are generated for the whole run (Analyze run on the run page, or npm run radar:analyze).";

  return (
    <div className="space-y-8">
      <PageHeader title="Insights" description={DESCRIPTION} actions={<Filters basePath="/dashboard/insights" {...options} />} />
      <p className="border-l-2 border-foreground pl-4 text-sm text-muted-foreground">{status}</p>

      {insights.cards.length === 0 ? (
        <EmptyState icon={Lightbulb} title="No insights for this selection" description="No gaps, unknown brands or linked sites were found in these answers." />
      ) : (
        <InsightGroups insights={insights.cards} prompts={prompts} />
      )}

      {insights.discovered.length > 0 ? (
        <Panel id="discovered" title="Discovered brands by answers" description="Untracked tools named as recommendations, with the number of answers in this selection.">
          <ul className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
            {insights.discovered.map((d) => (
              <li key={d.id} className="flex items-baseline justify-between gap-3 border-b py-1.5">
                <span>{d.name}</span>
                <span className="num text-muted-foreground">{d.inScope}</span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Panel id="domains" title="Linked domains" description="Domains of links in the answers: sources cited by models with web search, or links the models wrote from memory (which may be outdated).">
        {insights.domains.length === 0 ? (
          <EmptyState icon={Globe} title="No links in these answers" description="The models answered without writing any URLs." />
        ) : (
          <DomainTable domains={insights.domains} runId={options.selectedRunId} />
        )}
      </Panel>
    </div>
  );
}

import type { Metadata } from "next";
import { ChapterRail } from "@/components/chapter-rail";
import { BrandModelHeatmap } from "@/components/charts/brand-model-heatmap";
import { ShareOfVoiceBar } from "@/components/charts/share-of-voice-bar";
import { TrendLine } from "@/components/charts/trend-line";
import { RecommendationList } from "@/components/dashboard/recommendation-list";
import { ReportRunningHead } from "@/components/marketing/report-running-head";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SITE_HEADER_HEIGHT, SiteHeader } from "@/components/marketing/site-header";
import { CategoryTag } from "@/components/shared/category-tag";
import { DemoBadge } from "@/components/shared/demo-badge";
import { GapList } from "@/components/shared/gap-list";
import { getBrandModelMatrix, getDashboardStats, getGapList, getInsights, getModels, getPrompts, getShareOfVoice, getTrend } from "@/lib/data";
import { capitalize, formatDate, modelName, ordinalPosition, pct, providerName, pts } from "@/lib/format";
import { LINEUP_CHECKED_ON } from "@/lib/models";
import { isDemoData } from "@/lib/config";
import { NoRunsYet } from "@/components/shared/no-runs";
import { OWN_BRAND, PROMPT_CATEGORIES, type Model, type Prompt } from "@/lib/types";

/** Describes the trend in words; within ±0.5 points counts as flat. */
function trendWord(delta: number): string {
  if (delta > 0.005) return "Visibility is improving";
  if (delta < -0.005) return "Visibility is slipping";
  return "Visibility is flat";
}
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Report",
  description: "How often AI models recommend AeroLeads versus competitors, where it's missing, and what to do next.",
};

function Chapter({ title, heading, children }: { title: string; heading: string; children: ReactNode }) {
  return (
    <section data-chapter={title} className="border-t px-5 py-16 md:px-10 md:py-24">
      <h2 className="mb-8 max-w-[28ch] text-3xl font-semibold leading-tight tracking-tight md:text-4xl">{heading}</h2>
      {children}
    </section>
  );
}

function Prose({ children }: { children: ReactNode }) {
  return <div className="max-w-[68ch] space-y-4 text-lg leading-relaxed">{children}</div>;
}

interface MethodologyProps {
  prompts: Prompt[];
  models: Model[];
  latestRunAt: string | null;
  firstRunAt: string | null;
  runCount: number;
}

function Methodology({ prompts, models: allModels, latestRunAt, firstRunAt, runCount }: MethodologyProps) {
  const models = allModels.filter((m) => m.active);
  return (
    <Chapter title="Methodology" heading="How this report was made.">
      <div className="grid gap-12 xl:grid-cols-2">
        <Prose>
          <h3 className="text-base font-semibold">Prompts</h3>
          <p>
            {prompts.length} buyer-intent questions ({prompts.filter((p) => p.active).length} active), written in the voice of sales managers and recruiters, across four
            categories:{" "}
            {PROMPT_CATEGORIES.map((c, i) => (
              <span key={c}>
                {i > 0 ? (i === PROMPT_CATEGORIES.length - 1 ? " and " : ", ") : ""}
                {c} (<span className="num">{prompts.filter((p) => p.category === c).length}</span>)
              </span>
            ))}
            .
          </p>
          <h3 className="pt-4 text-base font-semibold">Date</h3>
          <p>
            {latestRunAt && firstRunAt ? (
                <>
                  Latest run started {formatDate(latestRunAt)}. Trend figures use the {runCount} weekly runs from {formatDate(firstRunAt)}.
                </>
              ) : (
                "No runs yet. Figures will appear after the first run."
              )}
          </p>
          {isDemoData() ? null : (
            <>
              <h3 className="pt-4 text-base font-semibold">Free models only</h3>
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  No web search was used, to keep the cost at $0. Every answer comes from the model alone, so it reflects what the model learned in
                  training rather than today&apos;s web.
                </li>
                <li>
                  DeepSeek, Qwen and Llama weren&apos;t available for free on the providers we planned to use. Qwen runs on Groq instead
                  (Qwen3.8 27B), Meta&apos;s Muse Ember 1.1 stands in for Llama, NVIDIA&apos;s Nemotron 3 Ultra was added, and DeepSeek answers are
                  pasted from its free web app.
                </li>
                <li>
                  ChatGPT, Claude and DeepSeek have no free API, so their answers are pasted by hand from the free web apps for the same 10 prompts.
                  They are labelled as manual samples wherever they appear.
                </li>
                <li>
                  Answers are capped at <span className="num">1,500</span> output tokens. Muse Ember is the one exception: it always reasons before
                  answering and that can&apos;t be switched off, so it gets <span className="num">2,500</span> tokens at low reasoning effort, leaving
                  similar room for the answer. Answers that hit the cap are marked truncated, since brands listed at the end may be missing.
                </li>
                <li>
                  Model lineup and free-tier limits checked on <span className="num">{formatDate(LINEUP_CHECKED_ON)}</span>.
                </li>
              </ul>
            </>
          )}
          <h3 className="pt-4 text-base font-semibold">How verification works</h3>
          <p>
            A first pass extracts each recommended brand, its position in the answer and the sentiment of the sentence around it. A second, independent
            pass re-reads the answer and confirms each mention. Mentions both passes agree on are marked verified; the rest stay in the data marked
            unverified for review.
          </p>
          <h3 className="pt-4 text-base font-semibold">Limitations</h3>
          <ul className="list-disc space-y-2 pl-5">
            {isDemoData() ? <li>All figures in this version are generated demo data. No models were queried.</li> : null}
            <li>AI answers vary between runs, even for the same question. One weekly sample per prompt and model is a snapshot, not a census.</li>
            <li>Prompts are written by us, not sampled from real buyer conversations, so they may over- or under-represent some intents.</li>
            <li>API responses can differ from what people see in consumer chat apps, which add memory, location and personalisation.</li>
          </ul>
        </Prose>
        <div className="space-y-10">
          <div>
            <h3 className="mb-3 font-semibold">Models</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 font-normal">Model</th>
                  <th scope="col" className="py-2 font-normal">Provider and id</th>
                  <th scope="col" className="py-2 text-right font-normal">Web search</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {models.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2">{modelName(m)}</td>
                    <td className="py-2 text-xs text-muted-foreground">
                      {providerName(m.provider)}
                      {m.provider === "manual" ? null : <span className="num block">{m.apiModelId}</span>}
                    </td>
                    <td className="py-2 text-right">{m.hasWebSearch ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <details className="group rounded-lg border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 font-semibold hover:bg-hover [&::-webkit-details-marker]:hidden">
              All {prompts.length} prompts
              <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
            </summary>
            <ol className="divide-y border-t">
              {prompts.map((p, i) => (
                <li key={p.id} className="grid grid-cols-[2rem_1fr] gap-2 px-4 py-2.5 text-sm">
                  <span className="num text-muted-foreground">{i + 1}</span>
                  <span className="space-y-1">
                    <span className="block">{p.text}</span>
                    <span className="flex gap-2">
                      <CategoryTag category={p.category} />
                      {p.active ? null : <span className="text-xs text-muted-foreground">{capitalize("paused")}</span>}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </details>
        </div>
      </div>
    </Chapter>
  );
}

export default async function ReportPage() {
  const [stats, sov, matrix, gaps, trend, insights, models, prompts] = await Promise.all([
    getDashboardStats(),
    getShareOfVoice(),
    getBrandModelMatrix(),
    getGapList(),
    getTrend(),
    getInsights(),
    getModels(),
    getPrompts(),
  ]);

  if (!stats || !sov || !matrix || !gaps || !insights || trend.length === 0) {
    return (
      <>
        <SiteHeader />
        <ChapterRail top={SITE_HEADER_HEIGHT + 32} />
        <div className="chapter-page">
          <main id="main">
            <article>
              <section data-chapter="Summary" className="px-5 pb-16 pt-12 md:px-10 md:pb-24 md:pt-20">
                <h1 className="mb-10 max-w-[20ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">AI visibility report</h1>
                <NoRunsYet className="max-w-2xl" />
              </section>
              <Methodology prompts={prompts} models={models} latestRunAt={null} firstRunAt={null} runCount={0} />
            </article>
          </main>
          <SiteFooter />
        </div>
      </>
    );
  }

  const leader = sov[0];
  const ownRank = sov.findIndex((r) => r.brand === OWN_BRAND) + 1;
  const firstTrend = trend[0];
  const lastTrend = trend[trend.length - 1];
  const ownRow = matrix.cells.filter((c) => c.brand === OWN_BRAND);
  const leaderGapModels = ownRow.filter((c) => c.rate < 0.2).length;

  return (
    <>
      <SiteHeader />
      <ChapterRail top={SITE_HEADER_HEIGHT + 32} />
      <ReportRunningHead top={SITE_HEADER_HEIGHT} />
      <div className="chapter-page">
        <main id="main">
          <article>
            <section data-chapter="Summary" className="px-5 pb-16 pt-12 md:px-10 md:pb-24 md:pt-20">
              <div className="mb-8 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                <span>Run of {formatDate(stats.run.startedAt)}</span>
                <DemoBadge />
              </div>
              <h1 className="max-w-[20ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
                AeroLeads is named in {pct(lastTrend.mentionRate, 0)} of AI answers to buyer questions.
              </h1>
              <div className="mt-10">
                <Prose>
                  <p>
                    We asked {models.length} AI models {stats.promptsTotal} questions that sales managers and recruiters ask when choosing a contact-data tool.
                    Across {stats.responseCount} answers, AeroLeads received <strong className="num">{pct(stats.ownShare)}</strong> of brand mentions, ranking{" "}
                    {ownRank} of {sov.length} brands. {leader.brand} led with <span className="num">{pct(leader.share)}</span>.
                  </p>
                  <p>
                    {trendWord(lastTrend.share - firstTrend.share)}: share of voice moved from <span className="num">{pct(firstTrend.share)}</span> to{" "}
                    <span className="num">{pct(lastTrend.share)}</span> over {trend.length} weekly runs
                    {stats.ownShareDelta !== null ? <>, <span className="num">{pts(stats.ownShareDelta)}</span> in the latest week</> : null}. But AeroLeads is still
                    missing from {gaps.length} prompts where two or more competitors are recommended.
                  </p>
                </Prose>
              </div>
              <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 border-y py-8 lg:grid-cols-4">
                {[
                  { label: "Share of voice", value: pct(stats.ownShare) },
                  { label: "Average position", value: ordinalPosition(stats.avgPosition) },
                  { label: "Prompts with AeroLeads", value: `${stats.promptsAppearing}/${stats.promptsTotal}` },
                  { label: "Best model", value: stats.bestModel ? pct(stats.bestModel.rate, 0) : "—", note: stats.bestModel ? modelName(stats.bestModel.model) : undefined },
                ].map((f) => (
                  <div key={f.label}>
                    <dt className="text-sm text-muted-foreground">{f.label}</dt>
                    <dd className="num mt-2 text-4xl font-medium tracking-tight md:text-5xl">{f.value}</dd>
                    {f.note ? <dd className="mt-1 text-sm text-muted-foreground">{f.note}</dd> : null}
                  </div>
                ))}
              </dl>
            </section>

            <Chapter title="Share of voice" heading={`${leader.brand} gets the most mentions. AeroLeads ranks ${ownRank} of ${sov.length}.`}>
              <Prose>
                <p>Share of voice is each brand&apos;s share of all brand mentions across every answer in the run. AeroLeads is shown in solid black.</p>
              </Prose>
              <div className="mt-10 grid gap-12 xl:grid-cols-2">
                <figure>
                  <figcaption className="mb-4 font-semibold">Share of voice by brand</figcaption>
                  <ShareOfVoiceBar data={sov} />
                </figure>
                <figure>
                  <figcaption className="mb-4 font-semibold">AeroLeads across {trend.length} weekly runs</figcaption>
                  <TrendLine data={trend} />
                </figure>
              </div>
            </Chapter>

            <Chapter title="By model" heading={`${stats.bestModel ? modelName(stats.bestModel.model) : null} recommends AeroLeads most. ${stats.worstModel ? modelName(stats.worstModel.model) : null} least.`}>
              <Prose>
                <p>
                  Models differ widely. {stats.bestModel ? modelName(stats.bestModel.model) : null} names AeroLeads in{" "}
                  <span className="num">{pct(stats.bestModel?.rate ?? 0, 0)}</span> of its answers, {stats.worstModel ? modelName(stats.worstModel.model) : null} in{" "}
                  <span className="num">{pct(stats.worstModel?.rate ?? 0, 0)}</span>. AeroLeads is below 20% on {leaderGapModels} of {matrix.models.length} models. Models
                  without web search rely on training data, so they change slowly; models with search react to new pages within weeks.
                </p>
              </Prose>
              <figure className="mt-10">
                <figcaption className="mb-4 font-semibold">Mention rate by brand and model</figcaption>
                <BrandModelHeatmap data={matrix} />
              </figure>
            </Chapter>

            <Chapter title="Gaps" heading={`${gaps.length} prompts recommend competitors without AeroLeads.`}>
              <Prose>
                <p>
                  A gap is an answer that recommends two or more competitors and not AeroLeads. These are the ten prompts with the most gaps, out of{" "}
                  {gaps.length}.
                </p>
              </Prose>
              <GapList items={gaps} limit={10} className="mt-10" />
            </Chapter>

            <Chapter title="Actions" heading="What to do next.">
              <Prose>
                <p>
                  Each action comes from a specific gap and the sources the models cited when answering it. Outreach targets are listicles and review
                  directories that models cite but that don&apos;t list AeroLeads.
                </p>
              </Prose>
              <div className="mt-10">
                <RecommendationList items={insights.recommendations.slice(0, 6)} linkEvidence={false} />
              </div>
            </Chapter>

            <Methodology prompts={prompts} models={models} latestRunAt={stats.run.startedAt} firstRunAt={firstTrend.startedAt} runCount={trend.length} />
          </article>
        </main>
        <SiteFooter />
      </div>
    </>
  );
}

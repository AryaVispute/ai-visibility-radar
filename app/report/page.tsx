import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ChapterRail } from "@/components/chapter-rail";
import { BrandModelHeatmap } from "@/components/charts/brand-model-heatmap";
import { ShareOfVoiceBar } from "@/components/charts/share-of-voice-bar";
import { TrendLine } from "@/components/charts/trend-line";
import { InsightGroups } from "@/components/dashboard/insight-groups";
import { SourceComparisonTable } from "@/components/dashboard/source-comparison";
import { ReportRunningHead } from "@/components/marketing/report-running-head";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SITE_HEADER_HEIGHT, SiteHeader } from "@/components/marketing/site-header";
import { CategoryTag } from "@/components/shared/category-tag";
import { GapList } from "@/components/shared/gap-list";
import { Markdown } from "@/components/shared/highlighted-response";
import { NoRunsYet } from "@/components/shared/no-runs";
import { SampleSize } from "@/components/shared/sample-size";
import { isDemoData } from "@/lib/config";
import { getBrandModelMatrix, getModels, getPrompts, getTrend } from "@/lib/data";
import { getFindingsData, getRenderedFindings } from "@/lib/findings/source";
import { capitalize, formatDate, modelName, ordinalPosition, pct, pctOrDash, providerName } from "@/lib/format";
import { MANUAL_APPS, MANUAL_PROMPT_COUNT, MANUAL_SETTING } from "@/lib/methodology";
import { DEFAULT_MAX_OUTPUT_TOKENS, FREE_MODELS, LINEUP_CHECKED_ON } from "@/lib/models";
import type { ReviewStats } from "@/lib/review";
import { LIVE_URL, REPO_URL, SITE_DESCRIPTION } from "@/lib/site";
import { OWN_BRAND, PROMPT_CATEGORIES, type Model, type Prompt } from "@/lib/types";

export const metadata: Metadata = {
  title: "Report",
  description: SITE_DESCRIPTION,
  openGraph: { type: "article", title: "AI visibility report: AeroLeads vs competitors", description: SITE_DESCRIPTION },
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
  runAt: string | null;
  truncated: number | null;
  answers: number | null;
  manualAnswers: number | null;
  review: ReviewStats | null;
}

function capOf(m: Model): number {
  return m.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
}

function Methodology({ prompts, models: allModels, runAt, truncated, answers, manualAnswers, review }: MethodologyProps) {
  const models = allModels.filter((m) => m.active);
  const api = models.filter((m) => m.provider !== "manual");
  const muse = FREE_MODELS.find((m) => m.key === "muse");
  const qwen = FREE_MODELS.find((m) => m.key === "qwen");
  const demo = isDemoData();
  return (
    <Chapter title="Methodology" heading="How this report was made.">
      <div className="grid gap-12 xl:grid-cols-2">
        <Prose>
          <h3 className="text-base font-semibold">Prompts</h3>
          <p>
            <span className="num">{prompts.filter((p) => p.active).length}</span> buyer-intent questions are asked each run (from a bank of{" "}
            <span className="num">{prompts.length}</span>), written in the voice of sales managers and recruiters, across four categories:{" "}
            {PROMPT_CATEGORIES.map((c, i) => (
              <span key={c}>
                {i > 0 ? (i === PROMPT_CATEGORIES.length - 1 ? " and " : ", ") : ""}
                {c} (<span className="num">{prompts.filter((p) => p.category === c && p.active).length}</span>)
              </span>
            ))}
            . Each question is sent exactly as written, with no system prompt.
          </p>
          <p>{runAt ? <>Data as of the run started {formatDate(runAt)}.</> : "No runs yet. Figures appear after the first analyzed run."}</p>

          <h3 className="pt-4 text-base font-semibold">Free models only, and why</h3>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              The whole project costs $0. It only calls free model tiers (OpenRouter models marked free, Gemini on the AI Studio free tier, Groq&apos;s free
              plan), refuses any model not marked free, and stops a run if a provider ever reports a cost. That makes it cheap to repeat every week.
            </li>
            <li>No web search is used, because it costs money. Answers come from what each model learned in training, not from today&apos;s web.</li>
            <li>
              DeepSeek, Qwen and Llama weren&apos;t free on the providers planned. Qwen runs on Groq instead, Meta&apos;s Muse Ember stands in for Llama,
              NVIDIA&apos;s Nemotron was added, and DeepSeek is sampled by hand from its free web app.
            </li>
            <li>
              A small qualitative sample: <span className="num">{MANUAL_PROMPT_COUNT}</span> prompts in each of{" "}
              {MANUAL_APPS.join(", ").replace(/, ([^,]*)$/, " and $1")}. These apps have no free API, so the same prompts are asked in each free web app,{" "}
              {MANUAL_SETTING}, and the answers pasted in.
              {manualAnswers !== null ? (
                <>
                  {" "}
                  This run has <span className="num">{manualAnswers}</span> manual answers.
                </>
              ) : null}{" "}
              They&apos;re shown separately from the API results and never counted in the headline numbers.
            </li>
            <li>
              Answers are capped at <span className="num">{DEFAULT_MAX_OUTPUT_TOKENS.toLocaleString("en-US")}</span> output tokens unless noted below.
              {muse ? (
                <>
                  {" "}
                  Muse Ember always reasons before answering and that can&apos;t be switched off, so it gets{" "}
                  <span className="num">{(muse.maxOutputTokens ?? 0).toLocaleString("en-US")}</span> tokens at low reasoning effort.
                </>
              ) : null}
              {qwen ? (
                <>
                  {" "}
                  Groq&apos;s free plan allows Qwen only about <span className="num">1,000</span> output tokens a minute, so each request is capped at{" "}
                  <span className="num">{qwen.maxOutputTokens}</span> with reasoning off, and an answer cut off at the cap is continued up to{" "}
                  <span className="num">{qwen.maxContinuations}</span> times and joined.
                </>
              ) : null}
              {truncated !== null && answers !== null ? (
                <>
                  {" "}
                  In this run <span className="num">{truncated}</span> of <span className="num">{answers}</span> answers still stopped at the cap; they&apos;re
                  analyzed and flagged, since brands listed at the end may be missing.
                </>
              ) : null}
            </li>
            <li>
              Model lineup and free-tier limits checked on <span className="num">{formatDate(LINEUP_CHECKED_ON)}</span>.
            </li>
          </ul>

          <h3 className="pt-4 text-base font-semibold">How answers are analyzed</h3>
          <p>
            Brands are found by rule: every spelling of each tracked brand is matched as a whole word, and a brand name inside a link to its own website
            doesn&apos;t count. A free model then labels each brand the rules found as recommended, named only or warned against. It can&apos;t add brands:
            any brand it claims that the rules didn&apos;t find is dropped, and so is any untracked tool name that doesn&apos;t appear in the answer. Share of
            voice counts recommendations only. Every figure shows its n, and anything based on fewer than five observations is flagged as a low sample.
          </p>
          {review && review.reviewedAnswers > 0 ? (
            <p>
              <>
                Extraction checked by hand on <span className="num">{review.answers}</span> answers:{" "}
                <strong className="num">{review.precision.value === null ? "—" : pct(review.precision.value, 0)}</strong> precision (
                <span className="num">
                  {review.precision.hits}/{review.precision.n}
                </span>
                ), <strong className="num">{review.recall.value === null ? "—" : pct(review.recall.value, 0)}</strong> recall (
                <span className="num">
                  {review.recall.hits}/{review.recall.n}
                </span>
                ), and <span className="num">{review.classification.value === null ? "—" : pct(review.classification.value, 0)}</span> of real mentions
                given the right type (
                <span className="num">
                  {review.classification.hits}/{review.classification.n}
                </span>
                ).
              </>
            </p>
          ) : null}

          <h3 className="pt-4 text-base font-semibold">Limitations</h3>
          <ul className="list-disc space-y-2 pl-5">
            {demo ? <li>All figures in this version are generated demo data. No models were queried.</li> : null}
            <li>API answers aren&apos;t consumer-app answers. Chat apps add web search, memory, location and personalisation that the API calls here don&apos;t.</li>
            <li>The sample is small: one answer per prompt and model per run, from {api.length} free API models and a handful of manual samples.</li>
            <li>One run per prompt. The same question asked twice can get a different answer, so single prompts are anecdotes; patterns across many prompts matter more.</li>
            <li>Model answers change over time as models are retrained or swapped, so results describe the week they were collected.</li>
            <li>Prompts are written by us, not sampled from real buyer conversations, so some intents may be over- or under-represented.</li>
          </ul>
        </Prose>
        <div className="space-y-10">
          <div>
            <h3 className="mb-3 font-semibold">Models</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 font-normal">Model</th>
                  <th scope="col" className="py-2 font-normal">Provider and model id</th>
                  <th scope="col" className="py-2 text-right font-normal">Output cap</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {models.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2 pr-3">{modelName(m)}</td>
                    <td className="py-2 pr-3 text-xs text-muted-foreground">
                      {providerName(m.provider)}
                      {m.provider === "manual" ? <span className="block">Free web app, pasted by hand</span> : <span className="num block break-all">{m.apiModelId}</span>}
                    </td>
                    <td className="num py-2 text-right">{m.provider === "manual" ? <span className="font-sans text-muted-foreground">App default</span> : capOf(m).toLocaleString("en-US")}</td>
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

function BuiltWith() {
  return (
    <Chapter title="Built with" heading="How I built this with Claude Code.">
      <Prose>
        <p>
          The whole tool, from the data model to this report, was built by giving Claude Code a series of written prompts and reviewing what it produced.
          Each prompt asked for a plan first; the plan was approved or changed, then built and tested in the browser before moving on.
        </p>
        <p>
          It runs on Next.js, Supabase and free model tiers only. Every prompt is published verbatim in the{" "}
          <Link href="/build-log" className="underline underline-offset-4">
            build log
          </Link>
          , and the code is on{" "}
          <a href={REPO_URL} className="underline underline-offset-4">
            GitHub
          </a>
          . The live site is{" "}
          <a href={LIVE_URL} className="underline underline-offset-4">
            radar.aryaaa.in
          </a>
          .
        </p>
      </Prose>
    </Chapter>
  );
}

/** A findings.md section, or nothing when it's missing. */
function FindingsSection({ text, title }: { text: string | undefined; title?: string }) {
  if (!text) return null;
  return (
    <div className="max-w-[68ch] space-y-3">
      {title ? <h3 className="font-semibold">{title}</h3> : null}
      <Markdown text={text} headingOffset={3} className="text-lg [&_li]:pl-1" />
    </div>
  );
}

function Shell({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="print:hidden">
        <ChapterRail top={SITE_HEADER_HEIGHT + 32} />
        <ReportRunningHead top={SITE_HEADER_HEIGHT} />
      </div>
      <div className="chapter-page">
        <main id="main">
          <article>{children}</article>
        </main>
        <SiteFooter />
      </div>
    </>
  );
}

export default async function ReportPage() {
  const [data, matrix, trend, models, prompts] = await Promise.all([getFindingsData(), getBrandModelMatrix({ includeManual: true }), getTrend(), getModels(), getPrompts()]);

  if (!data || !matrix) {
    return (
      <Shell>
        <section data-chapter="Summary" className="px-5 pb-16 pt-12 md:px-10 md:pb-24 md:pt-20">
          <h1 className="mb-10 max-w-[20ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">AI visibility report</h1>
          <NoRunsYet className="max-w-2xl" />
        </section>
        <Methodology prompts={prompts} models={models} runAt={null} truncated={null} answers={null} manualAnswers={null} review={null} />
        <BuiltWith />
      </Shell>
    );
  }

  const { stats, sov, gaps, insights, review, comparison } = data;
  const findings = await getRenderedFindings(data);
  const run = stats.run;
  const leader = sov[0];
  const ownRank = sov.findIndex((r) => r.brand === OWN_BRAND) + 1;
  const runModels = matrix.models;
  const apiMatrix = { models: runModels.filter((m) => m.provider !== "manual"), cells: matrix.cells };
  const manualMatrix = { models: runModels.filter((m) => m.provider === "manual"), cells: matrix.cells };
  const ideas = insights.cards.filter((c) => c.kind === "content_idea" || (c.kind === "outreach_target" && c.evidence.queries.length > 0));
  const shownIdeas = [...ideas.filter((c) => c.kind === "content_idea"), ...ideas.filter((c) => c.kind !== "content_idea")].slice(0, 6);

  return (
    <Shell>
      <section data-chapter="Summary" className="px-5 pb-16 pt-12 md:px-10 md:pb-24 md:pt-20">
        {isDemoData() ? (
          <p className="mb-8 rounded-sm border border-dashed border-foreground px-4 py-3 text-sm">
            Demo data: every figure in this report is generated sample data. No AI models were queried.
          </p>
        ) : null}
        <p className="mb-8 text-sm text-muted-foreground">
          Data as of {formatDate(run.startedAt)}
          {run.isPilot ? ` (${run.label ?? "pilot run"}, shown until an official run is analyzed)` : ""}. {stats.modelCount} models,{" "}
          <span className="num">{stats.responseCount}</span> analyzed answers.
        </p>
        <h1 className="max-w-[22ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
          AeroLeads gets {pctOrDash(stats.ownShare.value)} of AI recommendations for contact-data tools.
        </h1>
        <div className="mt-10 space-y-10">
          {findings.draft ? <p className="text-sm text-muted-foreground">Draft write-up; figures are live.</p> : null}
          <FindingsSection text={findings.sections.get("executive summary")} />
          <FindingsSection text={findings.sections.get("what we found")} title="What we found" />
        </div>
        <dl className="mt-12 grid grid-cols-2 gap-x-6 gap-y-8 border-y py-8 lg:grid-cols-4">
          {[
            { label: "Share of voice", value: pctOrDash(stats.ownShare.value), n: stats.ownShare.n, unit: "recommendations" },
            { label: "Average position when recommended", value: ordinalPosition(stats.avgPosition.value), n: stats.avgPosition.n, unit: "recommendations" },
            { label: "Answers recommending AeroLeads", value: pctOrDash(stats.recommendRate.value, 0), n: stats.responseCount, unit: "answers" },
            { label: "Prompts with a gap", value: String(gaps.length), n: stats.promptsTotal, unit: "prompts" },
          ].map((f) => (
            <div key={f.label}>
              <dt className="text-sm text-muted-foreground">{f.label}</dt>
              <dd className="num mt-2 text-4xl font-medium tracking-tight md:text-5xl">{f.value}</dd>
              <dd className="mt-1">
                <SampleSize n={f.n} unit={f.unit} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <Chapter title="Share of voice" heading={`${leader.brand} gets the most recommendations. AeroLeads ranks ${ownRank} of ${sov.length}.`}>
        <Prose>
          <p>
            Share of voice is each brand&apos;s share of all recommendations of tracked brands across every answer in the run. Brands that are only named,
            or warned against, don&apos;t count. AeroLeads is shown in solid black.
          </p>
        </Prose>
        <div className="mt-10 grid gap-12 xl:grid-cols-2">
          <figure>
            <figcaption className="mb-4 space-y-1">
              <span className="block font-semibold">Share of voice by brand</span>
              <SampleSize n={leader.n} unit="recommendations" />
            </figcaption>
            <ShareOfVoiceBar data={sov} />
          </figure>
          {trend.length > 1 ? (
            <figure>
              <figcaption className="mb-4 font-semibold">AeroLeads across {trend.length} runs</figcaption>
              <TrendLine data={trend} />
            </figure>
          ) : (
            <div className="space-y-2 self-center text-muted-foreground">
              <p className="font-semibold text-foreground">Trend</p>
              <p>A trend line appears after the second weekly run.</p>
            </div>
          )}
        </div>
      </Chapter>

      <Chapter
        title="By model"
        heading={stats.bestModel && stats.worstModel ? `${modelName(stats.bestModel.model)} names AeroLeads most, ${modelName(stats.worstModel.model)} least.` : "How each model answers."}
      >
        <Prose>
          <p>
            Each cell is the share of a model&apos;s answers that name the brand in any way, with the number of answers under each model. API models and the
            hand-sampled web apps are shown separately because they were collected differently.
          </p>
        </Prose>
        <figure className="mt-10">
          <figcaption className="mb-4 font-semibold">Free API models</figcaption>
          <BrandModelHeatmap data={apiMatrix} />
        </figure>
        <figure className="mt-12">
          <figcaption className="mb-4 font-semibold">Free web apps, sampled by hand</figcaption>
          {manualMatrix.models.length > 0 ? (
            <BrandModelHeatmap data={manualMatrix} />
          ) : (
            <p className="text-muted-foreground">No manual samples in this run yet.</p>
          )}
        </figure>
        {comparison && comparison.sharedPrompts > 0 ? (
          <figure className="mt-12">
            <figcaption className="mb-4 font-semibold">
              API vs web apps on the <span className="num">{comparison.sharedPrompts}</span> prompts asked both ways
            </figcaption>
            <SourceComparisonTable data={comparison} />
          </figure>
        ) : null}
      </Chapter>

      <Chapter title="Gaps" heading={`${gaps.length} of ${stats.promptsTotal} prompts recommend competitors without AeroLeads.`}>
        <Prose>
          <p>
            A gap is an answer that recommends two or more competitors and not AeroLeads. These are the prompts with the most gaps; each links to the actual
            answers.
          </p>
        </Prose>
        {gaps.length > 0 ? <GapList items={gaps} runId={run.id} limit={10} className="mt-10" /> : <p className="mt-10 text-muted-foreground">No gaps in this run.</p>}
      </Chapter>

      <Chapter title="New competitors" heading={insights.discovered.length ? `Models also recommend ${insights.discovered.length} tools we don't track.` : "No untracked tools came up."}>
        <Prose>
          <p>Tools the models recommended that aren&apos;t in the tracked list. Every name was checked against the answer text; the count is the number of answers that named it.</p>
        </Prose>
        {insights.discovered.length > 0 ? (
          <ul className="mt-10 grid max-w-4xl gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {insights.discovered.slice(0, 18).map((d) => (
              <li key={d.id} className="flex items-baseline justify-between gap-3 border-b py-2">
                <span>{d.name}</span>
                <span className="num text-sm text-muted-foreground">{d.inScope}</span>
              </li>
            ))}
          </ul>
        ) : null}
      </Chapter>

      <Chapter title="Actions" heading="What to do next.">
        <div className="space-y-12">
          <FindingsSection text={findings.sections.get("experiments for next week")} title="Experiments for next week" />
          {shownIdeas.length > 0 ? (
            <div className="space-y-4">
              <h3 className="font-semibold">Ideas from the gaps</h3>
              <InsightGroups insights={shownIdeas} prompts={prompts} />
            </div>
          ) : null}
          <p className="text-muted-foreground">
            All {insights.cards.length} insights, with evidence, are on the{" "}
            <Link href="/dashboard/insights" className="text-foreground underline underline-offset-4">
              insights page
            </Link>
            .
          </p>
        </div>
      </Chapter>

      <Methodology
        prompts={prompts}
        models={models}
        runAt={run.startedAt}
        truncated={stats.truncatedCount}
        answers={stats.responseCount}
        manualAnswers={stats.manualCount}
        review={review}
      />
      <BuiltWith />
    </Shell>
  );
}

import Link from "next/link";
import { ChapterRail } from "@/components/chapter-rail";
import { ShareOfVoiceBar } from "@/components/charts/share-of-voice-bar";
import { FitTitle } from "@/components/fit-title";
import { ChatTranscript } from "@/components/marketing/chat-transcript";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SITE_HEADER_HEIGHT, SiteHeader } from "@/components/marketing/site-header";
import { ActVisual, AskVisual, ExtractVisual } from "@/components/marketing/step-visuals";
import { PinnedSteps, type Step } from "@/components/pinned-steps";
import { DemoBadge } from "@/components/shared/demo-badge";
import { Button } from "@/components/ui/button";
import { getDashboardStats, getGapList, getInsights, getModels, getPrompts, getRunDetail, getShareOfVoice } from "@/lib/data";
import { getActionsSummary } from "@/lib/actions/load";
import { pct } from "@/lib/format";
import { NoRunsYet } from "@/components/shared/no-runs";
import { ordinalPosition, pctOrDash } from "@/lib/format";
import { OWN_BRAND } from "@/lib/types";

/** Shown in "How it works" before any run exists. Describes the process, not results. */
const ILLUSTRATIVE_MENTIONS = [
  { brand: "Apollo", position: 1, verified: true },
  { brand: "Hunter", position: 2, verified: true },
  { brand: "AeroLeads", position: 3, verified: false },
];
const ILLUSTRATIVE_GAP = {
  prompt: "What's a cheaper alternative to ZoomInfo for a startup?",
  competitors: ["Apollo", "Lusha", "Hunter"],
  missing: 5,
  total: 7,
  action: "Publish a “ZoomInfo alternatives” page that includes AeroLeads",
};

export default async function LandingPage() {
  const [stats, sov, gaps, insights, models, prompts, actions] = await Promise.all([
    getDashboardStats(),
    getShareOfVoice(),
    getGapList(),
    getInsights(),
    getModels(),
    getPrompts(),
    getActionsSummary(),
  ]);
  const a = actions;
  const actionFigures = [
    {
      label: "of sampled generated pages show crawlers a bot challenge",
      value: a.audit.programmatic ? pct(a.audit.programmaticChallenged / a.audit.programmatic, 0) : "–",
      href: "/actions/index-health",
      tool: "Index health",
    },
    {
      label: "of Google’s competitor lists leave out AeroLeads",
      value: a.gaps.withCompetitors ? pct(a.gaps.missing / a.gaps.withCompetitors, 0) : "–",
      href: "/actions/mention-gaps",
      tool: "Mention gaps",
    },
    { label: "recent Reddit and Quora threads ask which tool to use", value: String(a.community.buying), href: "/actions/community", tool: "Community" },
    { label: "topics buyers raise today, with drafts for the best 5", value: String(a.content.topics), href: "/actions/content", tool: "Content" },
  ];
  const run = stats ? await getRunDetail(stats.run.id) : null;
  const activePrompts = prompts.filter((p) => p.active);

  // A real gap from the latest run: competitors named, AeroLeads absent.
  const sampleGap = gaps?.find((g) => g.prompt.category === "alternative") ?? gaps?.[0];
  const sampleResponse = sampleGap?.gapResponses[0];
  const sampleModel = models.find((m) => m.id === sampleResponse?.modelId);

  // A response where AeroLeads is mentioned, to illustrate extraction.
  const extractSample = run?.responses.find((r) => r.mentions.some((m) => m.brand === OWN_BRAND) && r.mentions.length >= 3);
  // Before the first run, the step visuals fall back to an illustration of the process.
  const extractRows = extractSample
    ? extractSample.mentions.slice(0, 4).map((m) => ({ brand: m.brand, position: m.position, verified: m.verified }))
    : ILLUSTRATIVE_MENTIONS;
  const topRecommendation = insights?.recommendations[0];
  const ownRank = sov ? sov.findIndex((r) => r.brand === OWN_BRAND) + 1 : 0;

  const steps: Step[] = [
    {
      title: "Ask the models what buyers ask",
      body: `Every week, ${activePrompts.length} questions written the way sales managers and recruiters actually type them go to ${models.length} models, including ones that search the web.`,
      visual: <AskVisual prompt={sampleGap?.prompt.text ?? activePrompts[0]?.text ?? ILLUSTRATIVE_GAP.prompt} models={models} />,
    },
    {
      title: "Extract and verify every mention",
      body: "Each answer is parsed for the brands it recommends, their rank and the tone. A second pass confirms each mention before it counts.",
      visual: <ExtractVisual rows={extractRows} />,
    },
    {
      title: "Find the gaps, then act on them",
      body: "Prompts where competitors are named and AeroLeads isn't become a to-do list: pages to get listed on, comparisons to publish, guides to write.",
      visual: (
        <ActVisual
          {...(topRecommendation
            ? {
                prompt: topRecommendation.prompt.text,
                competitors: topRecommendation.competitors.slice(0, 3).map((c) => c.brand),
                missing: topRecommendation.gapResponses,
                total: topRecommendation.totalResponses,
                action: topRecommendation.action,
              }
            : ILLUSTRATIVE_GAP)}
        />
      ),
    },
  ];

  return (
    <>
      <SiteHeader />
      <ChapterRail top={SITE_HEADER_HEIGHT + 32} />
      <div className="chapter-page">
        <main id="main">
          <section data-chapter="Intro" className="flex flex-col justify-between gap-10 px-5 pb-14 pt-8 md:min-h-[calc(100svh-64px)] md:gap-12 md:px-10 md:pb-12 md:pt-16">
            <div>
              <FitTitle text="Is AeroLeads" />
              <FitTitle text="in the answer?" as="p" intro={false} />
            </div>
            <div className="grid gap-8 border-t pt-8 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
              <p className="max-w-[56ch] text-lg leading-relaxed md:text-xl">
                When a sales manager asks an AI assistant which email finder to buy, does it name AeroLeads? AI Visibility Radar asks {models.length} models real buyer
                questions every week and shows you where AeroLeads is missing, and what to do about it.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg" className="h-11 px-5">
                  <Link href="/dashboard">Open the dashboard</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="h-11 px-5">
                  <Link href="/report">Read the report</Link>
                </Button>
              </div>
            </div>
          </section>

          <section data-chapter="Problem" className="border-t px-5 py-20 md:px-10 md:py-28">
            <div className="grid gap-12 xl:grid-cols-2 xl:gap-16">
              <div className="max-w-[60ch] space-y-5">
                <h2 className="text-3xl font-semibold leading-tight tracking-tight md:text-5xl">Buyers now ask AI which tool to use.</h2>
                <p className="text-lg leading-relaxed text-muted-foreground">
                  Before they book a demo, prospects ask ChatGPT, Claude or Perplexity for a shortlist. The answer names four or five tools. If AeroLeads isn&apos;t one
                  of them, the buyer never visits the site, and nothing in your analytics shows it happened.
                </p>
                <p className="text-lg leading-relaxed text-muted-foreground">
                  Search rankings don&apos;t tell you this. You have to ask the models, at scale, and read what they say.
                </p>
              </div>
              {sampleGap && sampleResponse && sampleModel ? (
                <div className="space-y-3">
                  <ChatTranscript question={sampleGap.prompt.text} answer={sampleResponse.rawText} modelName={sampleModel.displayName} ownMentioned={false} />
                  <DemoBadge />
                </div>
              ) : null}
            </div>
          </section>

          <section id="how-it-works" data-chapter="How it works" className="scroll-mt-16 border-t px-5 py-20 md:px-10 md:py-28">
            <h2 className="mb-14 max-w-[24ch] text-3xl font-semibold leading-tight tracking-tight md:text-5xl">Three steps, every week.</h2>
            <PinnedSteps steps={steps} top={SITE_HEADER_HEIGHT + 32} />
          </section>

          <section data-chapter="Preview" className="border-t px-5 py-20 md:px-10 md:py-28">
            {stats && sov && gaps ? (
              <>
            <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
                  <div className="space-y-3">
                    <h2 className="text-3xl font-semibold leading-tight tracking-tight md:text-5xl">This week, in numbers.</h2>
                    <p className="max-w-[60ch] text-lg text-muted-foreground">
                      AeroLeads ranks #{ownRank} of {sov.length} brands by share of voice across {stats.responseCount} answers.
                    </p>
                  </div>
                  <DemoBadge />
                </div>
                <dl className="mb-14 grid grid-cols-2 gap-x-6 gap-y-10 border-y py-10 lg:grid-cols-4">
                  {[
                    { label: "Share of voice", value: pctOrDash(stats.ownShare.value) },
                    { label: "Average position", value: ordinalPosition(stats.avgPosition.value) },
                    { label: "Prompts with AeroLeads", value: `${stats.promptsAppearing}/${stats.promptsTotal}` },
                    { label: "Prompts with gaps", value: String(gaps.length) },
                  ].map((f) => (
                    <div key={f.label}>
                      <dt className="text-sm text-muted-foreground">{f.label}</dt>
                      <dd className="num mt-2 text-5xl font-medium tracking-tight md:text-6xl">{f.value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="max-w-3xl">
                  <h3 className="mb-4 font-semibold">Share of voice by brand</h3>
                  <ShareOfVoiceBar data={sov} />
                </div>
              </>
            ) : (
              <>
                <h2 className="mb-10 text-3xl font-semibold leading-tight tracking-tight md:text-5xl">This week, in numbers.</h2>
                <NoRunsYet className="max-w-2xl" />
              </>
            )}
          </section>

          <section id="actions" data-chapter="Actions" className="scroll-mt-16 border-t px-5 py-20 md:px-10 md:py-28">
            <h2 className="max-w-[20ch] text-3xl font-semibold leading-tight tracking-tight md:text-5xl">Radar measures it. Actions improves it.</h2>
            <p className="mt-5 max-w-[60ch] text-lg text-muted-foreground">
              AI answers repeat what the web says. Three free tools find what to fix on the web, and draft the work for a person to approve. Nothing is sent or posted
              automatically.
            </p>
            <dl className="mt-12 grid gap-x-6 gap-y-10 border-y py-10 sm:grid-cols-2 lg:grid-cols-4">
              {actionFigures.map((f) => (
                <div key={f.href}>
                  <dt className="sr-only">{f.tool}</dt>
                  <dd className="num text-5xl font-medium tracking-tight md:text-6xl">{f.value}</dd>
                  <dd className="mt-3 max-w-[28ch] text-sm text-muted-foreground">{f.label}</dd>
                  <dd className="mt-2 text-sm">
                    <Link href={f.href} className="underline underline-offset-2 hover:no-underline">
                      {f.tool}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-10 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5">
                <Link href="/actions">Open Radar actions</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5">
                <Link href="/actions/growth-plan">Read the growth plan</Link>
              </Button>
            </div>
          </section>

          <section data-chapter="Report" className="border-t px-5 py-20 md:px-10 md:py-32">
            <h2 className="max-w-[18ch] text-4xl font-semibold leading-[1.05] tracking-tight md:text-6xl">See where AeroLeads is missing.</h2>
            <p className="mt-5 max-w-[56ch] text-lg text-muted-foreground">
              The dashboard has every answer, mention and cited source. The report is a read-only summary you can share with the team.
            </p>
            <div className="mt-10 flex flex-wrap gap-3">
              <Button asChild size="lg" className="h-11 px-5">
                <Link href="/dashboard">Open the dashboard</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="h-11 px-5">
                <Link href="/report">Read the report</Link>
              </Button>
            </div>
          </section>
        </main>
        <SiteFooter />
      </div>
    </>
  );
}

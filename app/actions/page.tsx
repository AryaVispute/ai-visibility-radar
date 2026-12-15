import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionBento } from "@/components/actions/home/action-bento";
import { ActionsNav } from "@/components/actions/home/actions-nav";
import { CountUp } from "@/components/actions/home/count-up";
import { ExcerptRow } from "@/components/actions/home/excerpt-row";
import { HeroCard, type HeroAction } from "@/components/actions/home/hero-card";
import {
  HowItWorks,
  type HowStep,
} from "@/components/actions/home/how-it-works";
import { MotionRoot } from "@/components/actions/home/motion-root";
import { SiteFooter } from "@/components/marketing/site-footer";
import { DemoBadge } from "@/components/shared/demo-badge";
import { Button } from "@/components/ui/button";
import { getActionsOverview, getAnswerExcerpts } from "@/lib/actions/load";
import { getDashboardStats } from "@/lib/data";
import { formatDate, pct } from "@/lib/format";

export const metadata: Metadata = {
  title: "Radar actions",
  description:
    "AeroLeads gets a small share of AI recommendations. Four free tools find out why and draft the fixes for a person to approve.",
};

const ratio = (part: number, whole: number) => (whole ? part / whole : null);

export default function ActionsHome() {
  return (
    <MotionRoot>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <ActionsNav />
      <main id="main">
        <Suspense fallback={<HeroFallback />}>
          <ActionsBody />
        </Suspense>
      </main>
      <SiteFooter />
    </MotionRoot>
  );
}

function HeroFallback() {
  return (
    <div
      className="mx-auto grid min-h-[70vh] max-w-7xl gap-12 px-5 pt-14 md:px-10 md:pt-20 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]"
      role="status"
    >
      <span className="sr-only">Loading radar actions</span>
      <div className="space-y-4">
        <div className="h-14 w-4/5 rounded-md bg-muted" />
        <div className="h-14 w-3/5 rounded-md bg-muted" />
      </div>
      <div className="h-96 rounded-xl border" />
    </div>
  );
}

async function ActionsBody() {
  const [{ summary: s, share }, stats, excerpts] = await Promise.all([
    getActionsOverview(),
    getDashboardStats(),
    getAnswerExcerpts(),
  ]);
  const missRatio = ratio(s.gaps.missing, s.gaps.withCompetitors);
  const challengedRatio = ratio(
    s.audit.programmaticChallenged,
    s.audit.programmatic,
  );
  const sharePct = share?.value ?? null;

  const heroActions: HeroAction[] = [
    {
      name: "Index health",
      href: "/actions/index-health",
      value: challengedRatio === null ? "–" : pct(challengedRatio, 0),
      unit: "of generated pages challenged",
    },
    {
      name: "Mention gaps",
      href: "/actions/mention-gaps",
      value: missRatio === null ? "–" : pct(missRatio, 0),
      unit: "of lists skip AeroLeads",
    },
    {
      name: "Community",
      href: "/actions/community",
      value: String(s.community.buying),
      unit: "threads asking",
    },
    {
      name: "Content engine",
      href: "/actions/content",
      value: String(s.content.topics),
      unit: "topics today",
    },
  ];

  const steps: HowStep[] = [
    {
      title: "Measure with Radar",
      body: "Radar asks AI models the questions real buyers ask, reads every answer, and counts which tools each model recommends.",
      facts: [
        { value: String(stats?.promptsTotal ?? 0), label: "buyer questions" },
        { value: String(stats?.modelCount ?? 0), label: "AI models" },
        { value: String(share?.n ?? 0), label: "recommendations read" },
      ],
    },
    {
      title: "Find the gaps",
      body: "AI answers repeat what the web says. The tools look where the web talks about email finders and AeroLeads is missing: crawler blocks, tool lists, threads and today’s questions.",
      facts: [
        { value: String(s.gaps.missing), label: "lists without AeroLeads" },
        {
          value: String(s.community.buying),
          label: "threads asking for a tool",
        },
        { value: String(s.content.topics), label: "topics buyers raise today" },
      ],
    },
    {
      title: "Act with drafts a human approves",
      body: "Each tool drafts the fix (a pitch, a reply, a post) from facts on aeroleads.com. A person reads, edits and sends it. Nothing is posted or sent on its own.",
      facts: [
        {
          value: String(s.content.top.length * 4),
          label: "content drafts today",
        },
        { value: "0", label: "posted automatically" },
        { value: "$0", label: "cost per run" },
      ],
    },
  ];

  const tiles = [
    {
      value: sharePct === null ? null : sharePct * 100,
      decimals: 1,
      suffix: "%",
      label: "AeroLeads’ share of AI recommendations",
      n: share?.n,
    },
    {
      value: missRatio === null ? null : missRatio * 100,
      decimals: 0,
      suffix: "%",
      label: "of Google’s tool lists leave out AeroLeads",
      n: s.gaps.withCompetitors,
    },
    {
      value: s.community.threads,
      decimals: 0,
      suffix: "",
      label: "recent Reddit and Quora threads found",
    },
    {
      value: s.content.topics,
      decimals: 0,
      suffix: "",
      label: "content topics found today",
    },
  ];

  return (
    <>
      {/* Hero */}
      <section className="px-5 pt-14 pb-20 md:px-10 md:pt-20 lg:pb-28">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] lg:items-center lg:gap-16">
          <div>
            <h1 className="max-w-[16ch] text-[2.5rem] leading-[1.04] font-semibold tracking-[-0.03em] text-balance sm:text-6xl lg:text-[4.25rem]">
              {sharePct === null ? (
                "How AeroLeads gets into AI answers."
              ) : (
                <>
                  AeroLeads gets{" "}
                  <span className="font-mono font-medium tracking-[-0.09em] tabular-nums">
                    {pct(sharePct, 1)}
                  </span>{" "}
                  of AI recommendations. Here’s how we fix it.
                </>
              )}
            </h1>
            <p className="mt-6 max-w-[54ch] text-lg leading-relaxed text-muted-foreground">
              When buyers ask an AI model which email finder to use, it names
              Apollo, Hunter or Lusha. Four free tools find out why, and draft
              the fixes for a person to approve.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button asChild size="lg">
                <a href="#actions">See the 4 actions</a>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/actions/growth-plan">Read the growth plan</Link>
              </Button>
              <DemoBadge />
            </div>
          </div>
          <HeroCard share={sharePct} n={share?.n ?? 0} actions={heroActions} />
        </div>
      </section>

      {/* What AI says today */}
      {excerpts.length ? (
        <section aria-labelledby="ai-says" className="border-t py-16 md:py-20">
          <div className="px-5 md:px-10">
            <div className="mx-auto mb-8 flex max-w-7xl flex-wrap items-end justify-between gap-3">
              <h2
                id="ai-says"
                className="text-2xl font-semibold tracking-tight md:text-3xl"
              >
                What AI says today
              </h2>
              <p className="max-w-[52ch] text-sm text-muted-foreground">
                Real lines from the latest radar run
                {stats ? `, ${formatDate(stats.run.startedAt)}` : ""}. Each one
                recommends a competitor.
              </p>
            </div>
          </div>
          <ExcerptRow excerpts={excerpts} />
        </section>
      ) : null}

      {/* The 4 actions */}
      <section
        id="actions"
        aria-labelledby="actions-title"
        className="scroll-mt-24 border-t px-5 py-20 md:px-10 md:py-28"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 grid gap-4 md:grid-cols-2 md:items-end">
            <h2
              id="actions-title"
              className="max-w-[18ch] text-3xl font-semibold tracking-tight md:text-5xl md:leading-[1.05]"
            >
              Four actions, each fixing one reason AI skips AeroLeads.
            </h2>
            <p className="max-w-[50ch] text-muted-foreground md:justify-self-end">
              Each tool runs for $0 on free sources, makes a list and drafts,
              and leaves the sending to a person. Numbers are from each tool’s
              latest run.
            </p>
          </div>
          <ActionBento s={s} />
        </div>
      </section>

      {/* How it works */}
      <section
        aria-labelledby="how-title"
        className="border-t px-5 py-20 md:px-10 md:py-28"
      >
        <div className="mx-auto max-w-7xl">
          <h2
            id="how-title"
            className="mb-10 text-3xl font-semibold tracking-tight md:text-5xl"
          >
            How it works
          </h2>
          <HowItWorks steps={steps} />
        </div>
      </section>

      {/* Numbers today */}
      <section
        aria-labelledby="numbers-title"
        className="border-t px-5 py-20 md:px-10 md:py-24"
      >
        <div className="mx-auto max-w-7xl">
          <h2 id="numbers-title" className="sr-only">
            The numbers today
          </h2>
          <dl className="grid grid-cols-1 border-t border-l sm:grid-cols-2 lg:grid-cols-4">
            {tiles.map((t) => (
              <div
                key={t.label}
                className="flex flex-col justify-between gap-6 border-r border-b p-5 md:p-7"
              >
                <dt className="order-2 text-sm text-muted-foreground">
                  {t.label}
                  {t.n ? (
                    <span className="mt-1 block font-mono text-xs tabular-nums">
                      n = {t.n}
                    </span>
                  ) : null}
                </dt>
                <dd className="order-1 font-mono text-5xl font-medium tracking-tight tabular-nums md:text-6xl">
                  {t.value === null ? (
                    "–"
                  ) : (
                    <CountUp
                      value={t.value}
                      decimals={t.decimals}
                      suffix={t.suffix}
                    />
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* Call to action */}
      <section
        aria-labelledby="cta-title"
        className="border-t px-5 py-24 md:px-10 md:py-32"
      >
        <div className="mx-auto max-w-3xl text-center">
          <h2
            id="cta-title"
            className="text-3xl font-semibold tracking-tight text-balance md:text-5xl md:leading-[1.05]"
          >
            The plan for the next 30 days, with every number behind it.
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/actions/growth-plan">Read the growth plan</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/report">Open the report</Link>
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

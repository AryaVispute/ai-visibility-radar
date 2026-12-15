import type { Metadata } from "next";
import Link from "next/link";
import { IdeaList } from "@/components/actions/content/idea-list";
import { PageHeader } from "@/components/dashboard/page-header";
import { getActionsOverview } from "@/lib/actions/load";
import { TRIAGE } from "@/lib/actions/growth-plan/tasks";
import { formatDate, pct, pctOrDash } from "@/lib/format";

export const metadata: Metadata = { title: "Radar actions" };

interface Card {
  href: string;
  name: string;
  value: string;
  label: React.ReactNode;
  body: string;
  date: string | null;
}

export default async function ActionsHome() {
  const { summary: s, share } = await getActionsOverview();
  const doNow = TRIAGE.filter((t) => t.status === "Do now").length;
  const cards: Card[] = [
    {
      href: "/actions/index-health",
      name: "Index health",
      value: s.audit.programmatic ? pct(s.audit.programmaticChallenged / s.audit.programmatic, 0) : "–",
      label: (
        <>
          of sampled generated pages got a bot challenge (<span className="num">{s.audit.programmaticChallenged}</span> of <span className="num">{s.audit.programmatic}</span>)
        </>
      ),
      body: "Can search engines and AI crawlers read aeroleads.com? An outside-in audit of robots.txt, sitemaps and a sample of pages.",
      date: s.audit.date,
    },
    {
      href: "/actions/mention-gaps",
      name: "Mention gaps",
      value: s.gaps.withCompetitors ? pct(s.gaps.missing / s.gaps.withCompetitors, 0) : "–",
      label: (
        <>
          of pages that list competitors leave out AeroLeads (<span className="num">{s.gaps.missing}</span> of <span className="num">{s.gaps.withCompetitors}</span>)
        </>
      ),
      body: "US Google results for buyer searches, checked for competitors without AeroLeads, with a pitch draft for each top page.",
      date: s.gaps.date,
    },
    {
      href: "/actions/community",
      name: "Community",
      value: String(s.community.buying),
      label: (
        <>
          recent Reddit and Quora threads asking which tool to use, of <span className="num">{s.community.threads}</span> found
        </>
      ),
      body: "Threads where people ask for email finders or contact data, with a helpful, disclosed reply draft for each.",
      date: s.community.date,
    },
    {
      href: "/actions/content",
      name: "Content",
      value: String(s.content.topics),
      label: (
        <>
          topics buyers raise today, from <span className="num">{s.content.signals}</span> real questions, searches, videos and threads
        </>
      ),
      body: "Daily trend signals from Google, YouTube, Reddit and Quora, grouped into topics, with drafts for the five best ideas and a learning loop from results.",
      date: s.content.date,
    },
    {
      href: "/actions/growth-plan",
      name: "Growth plan",
      value: String(doNow),
      label: (
        <>
          tasks to do now, of <span className="num">{TRIAGE.length}</span> triaged from the founder’s list
        </>
      ),
      body: "The founder’s marketing list in 7 groups: what to do now, later or skip, and how an agent would run each task.",
      date: null,
    },
  ];

  return (
    <div className="space-y-10">
      <PageHeader demo={false} title="Radar actions" description="Radar measures AeroLeads’ AI visibility. Actions improves it." />

      <section aria-label="Why" className="max-w-[68ch] space-y-3 border-l-2 border-foreground pl-4">
        <p className="text-lg">
          AeroLeads gets <span className="num font-semibold">{share ? pctOrDash(share.value) : "–"}</span> of the recommendations AI models make for email and phone
          finders. AI answers repeat what the web says, so these tools fix the web: pages crawlers can read, the lists buyers trust, and the threads where people ask.
        </p>
        <p className="text-sm text-muted-foreground">Every number below is from the latest real run of each tool. Nothing is sent or posted automatically.</p>
      </section>

      {s.content.top.length ? (
        <section aria-labelledby="ideas-title" className="rounded-lg border p-5 md:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="ideas-title" className="text-lg font-semibold tracking-tight">
              Today’s 5 best content ideas
            </h2>
            <p className="text-xs text-muted-foreground">
              From the Content run of {formatDate(s.content.date)}.{" "}
              <Link href="/actions/content#ideas" className="underline underline-offset-2 hover:no-underline">
                See scores and sources
              </Link>
            </p>
          </div>
          <IdeaList topics={s.content.top} compact />
        </section>
      ) : null}

      <ul className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <li key={c.href}>
            <Link
              href={c.href}
              className="group flex h-full flex-col justify-between gap-8 rounded-lg border p-6 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
            >
              <div className="space-y-2">
                <h2 className="text-lg font-semibold underline-offset-4 group-hover:underline">{c.name}</h2>
                <p className="max-w-[48ch] text-sm text-muted-foreground">{c.body}</p>
              </div>
              <div className="space-y-1.5">
                <p className="num text-5xl font-medium leading-none tracking-tight">{c.value}</p>
                <p className="text-sm">{c.label}</p>
                {c.date ? <p className="text-xs text-muted-foreground">Last run {formatDate(c.date)}</p> : null}
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

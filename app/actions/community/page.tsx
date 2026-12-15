import type { Metadata } from "next";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { CommunityControls } from "@/components/actions/community/controls";
import { ReplyList } from "@/components/actions/community/reply-list";
import { ThreadTable } from "@/components/actions/community/thread-table";
import { chipHref, FilterChip as Chip, FilterGroup } from "@/components/actions/filter-chip";
import { RunLogDetails } from "@/components/actions/run-log";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/admin";
import { getCommunity, getCommunityDrafts } from "@/lib/actions/community/read";
import { buildCommunityReport, filterThreads, INTENT_LABEL, type ThreadFilter } from "@/lib/actions/community/report";
import { isGoogleRedirect, redirectLookups, searchText } from "@/lib/actions/community/threads";
import type { Intent, Platform } from "@/lib/actions/community/types";
import { formatDate, formatTime, pct } from "@/lib/format";
import { BRANDS, OWN_BRAND, type Brand } from "@/lib/types";

export const metadata: Metadata = { title: "Community" };

const BASE = "/actions/community";
const PLATFORMS: Platform[] = ["reddit", "quora"];
const INTENTS: Intent[] = ["recommendation", "comparison", "complaint", "other"];
const FOR_REAL = [
  "Use one real Reddit account in good standing (some history, real comments) and a real Quora profile that says you work at AeroLeads.",
  "Reply to 3 to 5 threads a day at most, only where you can genuinely help. Read each subreddit’s rules first; many ban links or self-promotion.",
  "Always keep the disclosure line. Never use fake or extra accounts, never ask for or trade votes, never reply to the same thread twice.",
  "Track clicks with the UTM links in each draft (utm_source=reddit or quora, utm_content=the community) and drop threads that never send anyone.",
  "Re-run weekly: Reddit archives threads after about 6 months, so only recent ones can still get a reply.",
];
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CommunityPage({ searchParams }: PageProps<"/actions/community">) {
  const sp = await searchParams;
  const p = first(sp.platform);
  const i = first(sp.intent);
  const c = first(sp.competitor);
  const filter: ThreadFilter = {
    platform: PLATFORMS.includes(p as Platform) ? (p as Platform) : null,
    intent: INTENTS.includes(i as Intent) ? (i as Intent) : null,
    competitor: BRANDS.includes(c as Brand) && c !== OWN_BRAND ? (c as Brand) : null,
  };
  const params = new URLSearchParams();
  if (filter.platform) params.set("platform", filter.platform);
  if (filter.intent) params.set("intent", filter.intent);
  if (filter.competitor) params.set("competitor", filter.competitor);
  const href = (key: string, value: string | null) => chipHref(BASE, params, key, value, "threads");

  const [{ result, from, note }, admin] = await Promise.all([getCommunity(), isAdmin()]);
  const { meta, threads } = result;
  const report = buildCommunityReport(threads);
  const drafts = admin ? await getCommunityDrafts(meta.id, from) : null;
  // The table shows the ranked threads; filters narrow them. "Other" intent is never ranked, so that filter shows all such threads.
  const pool = filter.intent === "other" ? threads.filter((t) => t.intent === "other") : report.top;
  const shown = filterThreads(pool, filter);
  const topCompetitors = report.competitorCounts.filter((x) => x.threads > 0).slice(0, 3);
  const when = meta.finishedAt ?? meta.startedAt;
  const lookups = redirectLookups(meta.log);
  const hasRun = threads.length > 0;

  return (
    <div className="space-y-8">
      <PageHeader
        demo={false}
        title="Community"
        description="Recent Reddit and Quora threads where people ask for email finders, contact data or lead-gen tools. Each one is a chance to give a genuinely useful, disclosed answer."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`${BASE}/export`} download>
                <Download aria-hidden /> Export CSV
              </a>
            </Button>
            <Suspense fallback={null}>
              <CommunityControls />
            </Suspense>
          </>
        }
      />

      <div className="space-y-2 border-l-2 border-foreground pl-4 text-sm">
        <p>
          <span className="font-medium">Nothing here is posted.</span> The tool finds threads through Google and drafts replies; a person reads the thread, checks the
          community’s rules and posts from their own account. Reply drafts are visible to admins only.
        </p>
        {hasRun ? (
          <p className="text-muted-foreground">
            Run on {formatDate(when)} at {formatTime(when)}: <span className="num">{meta.queriesUsed}</span> Google searches (US, {meta.recency}, via Serper)
            {lookups > 0 ? (
              <>
                {" "}and <span className="num">{lookups}</span> exact-title lookups that replace Google redirect links with direct thread links
              </>
            ) : null}
            ,{" "}
            <span className="num">{meta.resultsSeen}</span> results. {from === "supabase" ? "Loaded from Supabase." : "Loaded from the committed snapshot."}
            {note ? ` ${note}` : ""} Only Google’s title, snippet and link are used: Reddit and Quora pages are never fetched.
          </p>
        ) : null}
      </div>

      {!hasRun ? (
        <Panel title="No run yet" description="Run npm run actions:community, or sign in as admin and use Run. It needs SERPER_API_KEY and uses at most 15 searches.">
          <p className="text-sm text-muted-foreground">{note ?? "There are no threads to show."}</p>
        </Panel>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Threads found"
              value={report.threads}
              detail={
                <>
                  <span className="num">{report.byPlatform.reddit}</span> Reddit, <span className="num">{report.byPlatform.quora}</span> Quora, {meta.recency}
                </>
              }
            />
            <StatCard
              label="Buying intent"
              value={pct(report.buying / report.threads, 0)}
              detail={
                <>
                  <span className="num">{report.byIntent.recommendation}</span> ask for a recommendation, <span className="num">{report.byIntent.comparison}</span> compare tools
                </>
              }
            />
            <StatCard
              label="Most named competitor"
              value={topCompetitors[0]?.brand ?? "–"}
              detail={
                topCompetitors.length
                  ? topCompetitors.map((x, n) => (
                      <span key={x.brand}>
                        {n > 0 ? ", " : ""}
                        {x.brand} <span className="num">{x.threads}</span>
                      </span>
                    ))
                  : "No tracked competitor named in titles or snippets"
              }
            />
            <StatCard label="AeroLeads named" value={report.aeroleadsNamed} detail={<>of <span className="num">{report.threads}</span> threads, in the title or snippet</>} />
          </section>

          <Panel
            id="threads"
            title={`Top ${report.top.length} threads`}
            description="Scored by recency, buying intent (asking or comparing first), competitors named, AeroLeads not yet named, and Google position. Names and intent come from the title and snippet only."
          >
            <div className="mb-5 flex flex-wrap gap-x-6 gap-y-3">
              <FilterGroup label="Platform">
                <Chip href={href("platform", null)} active={!filter.platform}>All</Chip>
                <Chip href={href("platform", "reddit")} active={filter.platform === "reddit"}>Reddit</Chip>
                <Chip href={href("platform", "quora")} active={filter.platform === "quora"}>Quora</Chip>
              </FilterGroup>
              <FilterGroup label="Intent">
                <Chip href={href("intent", null)} active={!filter.intent}>All</Chip>
                {INTENTS.filter((x) => report.byIntent[x] > 0).map((x) => (
                  <Chip key={x} href={href("intent", x)} active={filter.intent === x}>
                    {INTENT_LABEL[x]}
                  </Chip>
                ))}
              </FilterGroup>
              <FilterGroup label="Names">
                <Chip href={href("competitor", null)} active={!filter.competitor}>Any</Chip>
                {topCompetitors.length
                  ? report.competitorCounts
                      .filter((x) => x.threads > 0)
                      .map((x) => (
                        <Chip key={x.brand} href={href("competitor", x.brand)} active={filter.competitor === x.brand}>
                          {x.brand}
                        </Chip>
                      ))
                  : null}
              </FilterGroup>
            </div>
            <ThreadTable threads={shown} drafts={drafts?.drafts ?? null} />
            {!admin ? <p className="mt-4 text-xs text-muted-foreground">Reply drafts are visible to admins only.</p> : null}
          </Panel>

          {drafts ? (
            <Panel
              id="replies"
              title="Reply drafts"
              description={`Admin only (from ${drafts.source}). Written by a free model from the thread’s title and snippet and the AeroLeads facts below, checked, and never posted. Each one ends with a disclosure line.`}
            >
              <ReplyList threads={report.top} drafts={drafts.drafts} facts={meta.facts} />
            </Panel>
          ) : null}

          <Panel id="searches" title="Searches" description={`Google, US results, ${meta.recency}, top 10 each.`}>
            <ul className="grid gap-x-8 gap-y-1 text-sm md:grid-cols-2">
              {meta.queries.map((q) => (
                <li key={searchText(q)} className="flex items-baseline justify-between gap-3 border-b py-1.5">
                  <span>{q.text}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{q.platform === "reddit" ? "Reddit" : "Quora"}</span>
                </li>
              ))}
            </ul>
            {meta.excluded.length ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm">
                  <span className="num">{meta.excluded.length}</span> results skipped (not a thread or question, off-topic, or only a Google redirect link)
                </summary>
                <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {meta.excluded.map((e) => (
                    <li key={e.url} className="break-all">
                      {e.reason}
                      {isGoogleRedirect(e.url) ? null : `: ${e.url}`}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </Panel>

          {admin ? (
            <Panel id="run-log" title="Run log" description="Admin only. What the run did, step by step.">
              <RunLogDetails lines={meta.log} />
            </Panel>
          ) : null}
        </>
      )}

      <Panel id="for-real" title="Doing this for real" description="How to turn these drafts into replies that help people and don’t get banned.">
        <ol className="list-decimal space-y-2 pl-5 text-sm marker:font-mono marker:text-muted-foreground">
          {FOR_REAL.map((s) => (
            <li key={s} className="max-w-[75ch] pl-1">
              {s}
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

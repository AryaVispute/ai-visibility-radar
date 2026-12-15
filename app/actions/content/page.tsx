import type { Metadata } from "next";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { ContentCalendar } from "@/components/actions/content/calendar";
import { ContentControls } from "@/components/actions/content/controls";
import { DraftReview } from "@/components/actions/content/draft-review";
import { IdeaList } from "@/components/actions/content/idea-list";
import { SignalList } from "@/components/actions/content/signal-list";
import { TopicTable } from "@/components/actions/content/topic-table";
import { WeightsTable } from "@/components/actions/content/weights-table";
import { chipHref, FilterChip as Chip, FilterGroup } from "@/components/actions/filter-chip";
import { RunLogDetails } from "@/components/actions/run-log";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/admin";
import { getContent, getContentCalendar, getContentDrafts } from "@/lib/actions/content/read";
import { buildContentReport } from "@/lib/actions/content/report";
import { SOURCE_LABEL } from "@/lib/actions/content/topics";
import { DRAFT_FORMATS, SIGNAL_SOURCES, type SignalSource } from "@/lib/actions/content/types";
import { formatDate, formatTime } from "@/lib/format";

export const metadata: Metadata = { title: "Content" };

const BASE = "/actions/content";
const FOR_REAL = [
  "Each morning, read today’s 5 ideas, approve the drafts worth posting, edit them in your own voice, and put them on the calendar. Edits are checked again: facts by id, the tracking link once, no unsupported claims.",
  "Post from real company and team accounts. Reddit answers keep their disclosure line and go only where a subreddit allows them; LinkedIn and YouTube posts say plainly what AeroLeads is.",
  "Each draft has its own tracking link (utm_source = the channel, utm_content = the topic). After a week, enter views from the platform and clicks and signups from analytics for that link.",
  "The next run learns from those results: topic kinds and formats that bring more clicks and signups per view get a higher weight, shown below with the reason. Few results move the weights only a little.",
];
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function ContentPage({ searchParams }: PageProps<"/actions/content">) {
  const sp = await searchParams;
  const s = first(sp.source);
  const source = SIGNAL_SOURCES.includes(s as SignalSource) ? (s as SignalSource) : null;
  const params = new URLSearchParams();
  if (source) params.set("source", source);

  const [{ result, from, note }, admin] = await Promise.all([getContent(), isAdmin()]);
  const { meta, signals, topics } = result;
  const report = buildContentReport(result);
  const [drafts, calendar] = admin ? await Promise.all([getContentDrafts(meta.id, from), getContentCalendar(from)]) : [null, null];
  const labels = new Map(topics.map((t) => [t.key, t.label]));
  const shownSignals = source ? signals.filter((x) => x.source === source) : signals;
  const when = meta.finishedAt ?? meta.startedAt;
  const hasRun = topics.length > 0;
  const passed = drafts?.drafts.filter((d) => d.status === "ok").length ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        demo={false}
        title="Content"
        description="What US buyers are asking about email and phone finders today, grouped into topics and scored, with drafts for the five best ideas."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`${BASE}/export`} download>
                <Download aria-hidden /> Export CSV
              </a>
            </Button>
            <Suspense fallback={null}>
              <ContentControls />
            </Suspense>
          </>
        }
      />

      <div className="space-y-2 border-l-2 border-foreground pl-4 text-sm">
        <p>
          <span className="font-medium">Nothing here is posted.</span> The tool reads what people search, ask and watch, and drafts posts; a person approves, edits and
          publishes them. Drafts, the calendar and results are visible to admins only.
        </p>
        {hasRun ? (
          <p className="text-muted-foreground">
            Run on {formatDate(when)} at {formatTime(when)}: <span className="num">{meta.googleSearches}</span> Google searches (US, via Serper),{" "}
            <span className="num">{meta.youtubeSearches}</span> YouTube searches (US, last 180 days), the latest Community Radar threads and the radar’s gap questions.{" "}
            {from === "supabase" ? "Loaded from Supabase." : "Loaded from the committed snapshot."}
            {note ? ` ${note}` : ""}
          </p>
        ) : null}
      </div>

      {!hasRun ? (
        <Panel title="No run yet" description="Run npm run actions:content, or sign in as admin and use Run. It needs SERPER_API_KEY and YOUTUBE_API_KEY.">
          <p className="text-sm text-muted-foreground">{note ?? "There are no topics to show."}</p>
        </Panel>
      ) : (
        <>
          <Panel
            id="ideas"
            title="Today’s 5 best content ideas"
            description="Topics buyers raise in several places at once, scored out of 100 by how many sources raise them, how often, how recently, how many competitors they name, and whether AeroLeads is missing. A learned weight multiplies the score once posts have results."
          >
            <IdeaList topics={report.top} />
          </Panel>

          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Signals"
              value={report.signals}
              detail={
                <>
                  on-topic, of <span className="num">{report.seen}</span> questions, searches, videos and threads read
                </>
              }
            />
            <StatCard label="Topics" value={report.topics} detail="with 2 or more signals; the top 5 get drafts" />
            <StatCard
              label="AeroLeads named"
              value={report.aeroleadsNamed}
              detail={
                <>
                  of <span className="num">{report.signals}</span> signals
                </>
              }
            />
            {admin && drafts ? (
              <StatCard
                label="Drafts ready"
                value={`${passed}/${drafts.drafts.length}`}
                detail={`passed the checks (${DRAFT_FORMATS.length} formats per idea)`}
              />
            ) : (
              <StatCard
                label="YouTube"
                value={report.bySource.youtube}
                detail="recent US videos on these topics"
              />
            )}
          </section>

          {drafts ? (
            <Panel
              id="drafts"
              title="Drafts"
              description={`Admin only (from ${drafts.source}). Written by a free model from each topic’s real signals and AeroLeads facts quoted from aeroleads.com, checked, and scored for quality. Approve, edit or reject each one.`}
            >
              <div className="space-y-10">
                {report.top.map((t) => (
                  <section key={t.key} aria-labelledby={`drafts-${t.rank}`} className="space-y-3">
                    <h3 id={`drafts-${t.rank}`} className="font-semibold">
                      <span className="num mr-2 text-muted-foreground">{t.rank}</span>
                      {t.label}
                    </h3>
                    <div className="grid gap-4 xl:grid-cols-2">
                      {DRAFT_FORMATS.map((f) => {
                        const d = drafts.drafts.find((x) => x.topicKey === t.key && x.format === f);
                        return d ? <DraftReview key={d.id} draft={d} facts={meta.facts} /> : null;
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </Panel>
          ) : null}

          {admin ? (
            <Panel id="calendar" title="Content calendar" description="Admin only. Approved drafts by planned date, the ones still without a date, and what’s been published with its results.">
              {calendar ? (
                <ContentCalendar items={calendar} weights={meta.weights} />
              ) : (
                <p className="text-sm text-muted-foreground">The calendar needs the Supabase tables: run migration 0009, then npm run actions:content -- --upload.</p>
              )}
            </Panel>
          ) : null}

          <Panel id="topics" title={`All ${report.topics} topics`} description="Every topic with 2 or more signals, highest score first. General topics (no clear question type) are listed but never drafted.">
            <TopicTable topics={topics} />
          </Panel>

          <Panel id="signals" title="Trend signals" description="What the topics are built from, as each source returned it. Google’s People also ask and related searches show what people search now.">
            <div className="mb-5">
              <FilterGroup label="Source">
                <Chip href={chipHref(BASE, params, "source", null, "signals")} active={!source}>
                  All <span className="num">{report.signals}</span>
                </Chip>
                {SIGNAL_SOURCES.filter((x) => report.bySource[x] > 0).map((x) => (
                  <Chip key={x} href={chipHref(BASE, params, "source", x, "signals")} active={source === x}>
                    {SOURCE_LABEL[x]} <span className="num">{report.bySource[x]}</span>
                  </Chip>
                ))}
              </FilterGroup>
            </div>
            <SignalList signals={shownSignals} topicLabel={labels} />
          </Panel>

          <Panel
            id="weights"
            title="What the engine has learned"
            description={
              meta.weights.results
                ? `Weights used for this run, from ${meta.weights.results} published post${meta.weights.results === 1 ? "" : "s"} with results. Result rate = (clicks + 5 × signups) ÷ views.`
                : "No published posts with results yet, so every weight is 1. Once posts have views, clicks and signups, better topic kinds and formats move up."
            }
          >
            <WeightsTable weights={meta.weights} />
          </Panel>

          {admin ? (
            <Panel id="run-log" title="Run log" description="Admin only. What the run did, step by step.">
              <RunLogDetails lines={meta.log} />
            </Panel>
          ) : null}
        </>
      )}

      <Panel id="for-real" title="Doing this for real" description="How the daily routine works, from idea to results.">
        <ol className="list-decimal space-y-2 pl-5 text-sm marker:font-mono marker:text-muted-foreground">
          {FOR_REAL.map((x) => (
            <li key={x} className="max-w-[75ch] pl-1">
              {x}
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

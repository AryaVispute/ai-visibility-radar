import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { getActionsOverview } from "@/lib/actions/load";
import { GROUPS, MODULES, TRIAGE, type TaskStatus } from "@/lib/actions/growth-plan/tasks";
import { INTENT_LABEL } from "@/lib/actions/community/report";
import { formatDate, pct, pctOrDash } from "@/lib/format";

export const metadata: Metadata = { title: "Growth plan" };

const STATUS_ORDER: TaskStatus[] = ["Do now", "Later", "Skip"];
const groupName = (id: string) => GROUPS.find((g) => g.id === id)?.name ?? id;

function A({ href, children }: { href: string; children: React.ReactNode }) {
  const external = href.startsWith("http");
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:no-underline">
      {children}
    </a>
  ) : (
    <Link href={href} className="underline underline-offset-2 hover:no-underline">
      {children}
    </Link>
  );
}

const N = ({ children }: { children: React.ReactNode }) => <span className="num">{children}</span>;

export default async function GrowthPlanPage() {
  const { summary: s, share } = await getActionsOverview();
  const sov = share ? pctOrDash(share.value) : "–";
  const progShare = s.audit.programmatic ? pct(s.audit.programmaticChallenged / s.audit.programmatic, 0) : "–";
  const allShare = s.audit.sampled ? pct(s.audit.challenged / s.audit.sampled, 0) : "–";
  const missShare = s.gaps.withCompetitors ? pct(s.gaps.missing / s.gaps.withCompetitors, 0) : "–";
  const rows = [...TRIAGE].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) || GROUPS.findIndex((g) => g.id === a.group) - GROUPS.findIndex((g) => g.id === b.group));
  const skips = TRIAGE.filter((t) => t.status === "Skip");

  const routine = [
    {
      tool: "Index health",
      href: MODULES["index-health"].href,
      week: "Monday: re-run the audit after any Cloudflare or template change; compare with Search Console’s indexed pages.",
      owner: "Me; a developer changes settings",
      watch: "Indexed pages (Search Console)",
      now: (
        <>
          <N>{s.audit.readable}</N> of <N>{s.audit.sampled}</N> sampled pages readable by a crawler
        </>
      ),
    },
    {
      tool: "Mention gaps",
      href: MODULES["mention-gaps"].href,
      week: "Tuesday: run it, review the top drafts, send 5 to 10 pitches, log every reply.",
      owner: "Me; the founder approves the first batch",
      watch: "Placements won (lists that add AeroLeads)",
      now: (
        <>
          <N>{s.gaps.missing}</N> pages to win, <N>{s.gaps.missingIndependent}</N> of them independent
        </>
      ),
    },
    {
      tool: "Community",
      href: MODULES.community.href,
      week: "Daily: 3 to 5 disclosed replies to recent threads. Friday: re-run the search.",
      owner: "Me, from one real account",
      watch: "Replies, clicks and signups via UTM links",
      now: (
        <>
          <N>{s.community.buying}</N> recent threads asking which tool to use
        </>
      ),
    },
    {
      tool: "Content",
      href: MODULES.content.href,
      week: "Daily: read today’s 5 ideas, approve and edit 1 or 2 drafts, publish them. Friday: enter views, clicks and signups so the next runs learn.",
      owner: "Me; the founder approves the voice in week 1",
      watch: "Clicks and signups per post (UTM), and the learned weights",
      now: (
        <>
          <N>{s.content.topics}</N> topics today, top: {s.content.top[0]?.label ?? "–"}
        </>
      ),
    },
    {
      tool: "Radar",
      href: "/dashboard",
      week: "Weekly run (automatic), then read what changed and why.",
      owner: "Automatic; I review",
      watch: "AeroLeads’ share of AI recommendations",
      now: (
        <>
          <N>{sov}</N> today
        </>
      ),
    },
    {
      tool: "All of it",
      href: "/actions",
      week: "Friday: one short report to the founder: what was sent, what was won, what to stop.",
      owner: "Me",
      watch: "Paying customers from tracked links",
      now: <>Starts counting once UTM links are live</>,
    },
  ];

  return (
    <div className="space-y-8">
      <PageHeader demo={false} title="Growth plan" description="The founder’s marketing list, triaged, with the four tools built so far and what to do in the first 30 days." />

      {/* a. Summary */}
      <section aria-labelledby="summary-h" className="max-w-[72ch] space-y-3">
        <h2 id="summary-h" className="text-xl font-semibold">
          Summary
        </h2>
        <p className="text-lg leading-relaxed">
          AeroLeads gets <N>{sov}</N> of the recommendations AI models make when buyers ask for an email or phone finder. The main reasons are on the web, not in the
          models: crawlers can’t read most of AeroLeads’ generated pages (<N>{progShare}</N> got a bot challenge), and <N>{missShare}</N> of the lists that name
          competitors leave AeroLeads out. The four tools attack those reasons: Index health finds what blocks crawlers, Mention gaps finds the lists to get onto,
          Community finds the people asking right now, and Content turns what they ask into posts that answer it.
        </p>
      </section>

      {/* b. His list in 7 groups */}
      <Panel id="groups" title="The task list, in 7 groups" description="Everything on the founder’s sheet fits one of these.">
        <ol className="divide-y border-y text-sm">
          {GROUPS.map((g, i) => (
            <li key={g.id} className="grid gap-1 py-3 md:grid-cols-[14rem_1fr] md:gap-6">
              <span className="font-medium">
                <span className="num mr-2 text-muted-foreground">{i + 1}</span>
                {g.name}
              </span>
              <span className="text-muted-foreground">{g.summary}</span>
            </li>
          ))}
        </ol>
      </Panel>

      {/* c. Triage table in his column format */}
      <Panel id="triage" title="Triage" description="In the sheet’s own columns. Do now first, then Later, then Skip. Rows marked “Built” already run as a Radar Actions tool.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[78rem] text-sm">
            <caption className="sr-only">Every task group triaged: status, priority, next action, accounts, agent access and execution plan</caption>
            <thead>
              <tr className="border-b text-left align-bottom text-muted-foreground">
                <th scope="col" className="w-[15rem] py-2 pr-4 font-normal">Task</th>
                <th scope="col" className="py-2 pr-4 font-normal">Status</th>
                <th scope="col" className="py-2 pr-4 font-normal">Priority</th>
                <th scope="col" className="w-[18rem] py-2 pr-4 font-normal">Recommendation / next action</th>
                <th scope="col" className="py-2 pr-4 font-normal">Accounts needed</th>
                <th scope="col" className="py-2 pr-4 font-normal">Access an AI agent needs</th>
                <th scope="col" className="w-[18rem] py-2 font-normal">Agent execution plan</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.task} className="border-b align-top">
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span className="font-medium">{t.task}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{groupName(t.group)}</span>
                    {t.built ? (
                      <Link href={MODULES[t.built].href} className="mt-1 inline-block rounded-sm border border-foreground px-1 text-[0.6875rem] leading-4 hover:bg-foreground hover:text-background">
                        Built: {MODULES[t.built].name}
                      </Link>
                    ) : null}
                  </th>
                  <td className={t.status === "Do now" ? "py-3 pr-4 font-semibold" : t.status === "Skip" ? "py-3 pr-4 text-muted-foreground line-through decoration-1" : "py-3 pr-4"}>
                    {t.status}
                  </td>
                  <td className="py-3 pr-4">{t.priority}</td>
                  <td className="py-3 pr-4">{t.recommendation}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{t.accounts || "–"}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{t.agentAccess || "–"}</td>
                  <td className="py-3 text-muted-foreground">{t.agentPlan || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* d. The tasks built */}
      <Panel id="built" title="The four tasks I built, and why" description="Picked because each one attacks a reason AI models skip AeroLeads, runs for $0, and needs no access to AeroLeads’ accounts.">
        <section aria-label="Live numbers" className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Index health"
            value={progShare}
            detail={
              <>
                of <N>{s.audit.programmatic}</N> sampled generated pages got a bot challenge. <A href={MODULES["index-health"].href}>Open the audit</A>
              </>
            }
          />
          <StatCard
            label="Mention gaps"
            value={missShare}
            detail={
              <>
                of <N>{s.gaps.withCompetitors}</N> competitor lists leave out AeroLeads. <A href={MODULES["mention-gaps"].href}>Open the list</A>
              </>
            }
          />
          <StatCard
            label="Community"
            value={s.community.buying}
            detail={
              <>
                of <N>{s.community.threads}</N> recent threads ask which tool to use. <A href={MODULES.community.href}>Open the threads</A>
              </>
            }
          />
          <StatCard
            label="Content"
            value={s.content.topics}
            detail={
              <>
                topics buyers raise today, from <N>{s.content.signals}</N> signals. <A href={MODULES.content.href}>Open today’s ideas</A>
              </>
            }
          />
        </section>
        <ul className="mt-6 max-w-[75ch] space-y-2 text-sm">
          <li>
            <span className="font-medium">Index health:</span> AI search tools and Google can only recommend pages they can read. This checks that from the outside, the
            way a crawler sees it.
          </li>
          <li>
            <span className="font-medium">Mention gaps:</span> AI answers repeat the “best tools” lists that rank on Google. Getting onto those lists is the most direct
            way into the answers.
          </li>
          <li>
            <span className="font-medium">Community:</span> Reddit and Quora threads are read by buyers today and used by AI models tomorrow. An honest, disclosed answer
            helps both.
          </li>
          <li>
            <span className="font-medium">Content:</span> AI models learn from what gets published and linked. Posts that answer the questions buyers ask today (from
            Google, YouTube, Reddit and the radar’s own gaps) put AeroLeads into those answers, and results decide what gets written next.
          </li>
        </ul>
      </Panel>

      {/* e. Key findings */}
      <Panel id="findings" title="Key findings" description="From the latest run of each tool.">
        <ol className="max-w-[75ch] list-decimal space-y-4 pl-5 text-sm marker:font-mono marker:text-muted-foreground">
          <li className="pl-1">
            <span className="font-medium">Cloudflare blocks crawlers on the generated pages.</span> <N>{s.audit.programmaticChallenged}</N> of{" "}
            <N>{s.audit.programmatic}</N> sampled people, company and list pages (<N>{progShare}</N>) answered our polite crawler with a bot challenge;{" "}
            <N>{s.audit.challenged}</N> of <N>{s.audit.sampled}</N> sampled pages overall (<N>{allShare}</N>). robots.txt {s.audit.googlebotAllowed ? "allows" : "does not allow"}{" "}
            Googlebot on these pages and allows {s.audit.aiAllowed.join(", ") || "no AI crawler"}
            {s.audit.aiBlocked.length ? `; it blocks ${s.audit.aiBlocked.join(", ")}` : ""}. We can’t test how Cloudflare treats the real Googlebot or AI crawlers without
            pretending to be them, which we won’t do: check Cloudflare’s verified-bot setting and Search Console’s crawl stats (
            <A href={MODULES["index-health"].href}>details</A>).
          </li>
          <li className="pl-1">
            <span className="font-medium">
              <N>{missShare}</N> of competitor lists leave out AeroLeads.
            </span>{" "}
            Of <N>{s.gaps.withCompetitors}</N> pages from <N>{s.gaps.searches}</N> US Google searches that name competitors, <N>{s.gaps.missing}</N> don’t mention AeroLeads
            and <N>{s.gaps.withAeroLeads}</N> do. <N>{s.gaps.missingIndependent}</N> of the missing pages are independent sites; the other <N>{s.gaps.missingVendor}</N> are
            other tool companies’ blogs. {s.gaps.topCompetitor ? `${s.gaps.topCompetitor.brand} appears most, on ${s.gaps.topCompetitor.pages} pages.` : ""} Top independent
            pages:{" "}
            {s.gaps.top.map((p, i) => (
              <span key={p.url}>
                {i > 0 ? "; " : ""}
                <A href={p.url}>{p.title}</A> ({p.host})
              </span>
            ))}
            .
          </li>
          <li className="pl-1">
            <span className="font-medium">People ask, and nobody names AeroLeads.</span> <N>{s.community.buying}</N> of <N>{s.community.threads}</N> recent Reddit and
            Quora threads ask which tool to use or compare tools, and <N>{s.community.aeroleadsNamed}</N> name AeroLeads in the title or snippet. Top threads:
            <ul className="mt-2 space-y-1">
              {s.community.top.map((t) => (
                <li key={t.url}>
                  <A href={t.url}>{t.title}</A>{" "}
                  <span className="text-muted-foreground">
                    ({t.platform === "reddit" ? (t.community ?? "Reddit") : "Quora"}, {INTENT_LABEL[t.intent].toLowerCase()})
                  </span>
                </li>
              ))}
            </ul>
          </li>
        </ol>
      </Panel>

      {/* f. Quick wins not built */}
      <Panel id="quick-wins" title="Quick wins I didn’t build" description="High value, little code: they need AeroLeads’ own accounts.">
        <ul className="max-w-[75ch] space-y-3 text-sm">
          <li>
            <span className="font-medium">Salesforce AppExchange listing.</span> AeroLeads isn’t listed. Salesforce buyers look there first, and the security review
            takes weeks, so starting now matters more than polishing.
          </li>
          <li>
            <span className="font-medium">Automatic review requests to happy users.</span> One short email to users who exported contacts more than once, with links to
            G2 and the Chrome Web Store. Ask for an honest review, never pay for a good one.
          </li>
        </ul>
      </Panel>

      {/* g. What I'd skip */}
      <Panel id="skip" title="What I’d skip, and what to do instead" description="These are on the list in good faith, but each one risks more than it can win.">
        <ul className="divide-y border-y text-sm">
          {skips.map((t) => (
            <li key={t.task} className="grid gap-1 py-3 md:grid-cols-[18rem_1fr] md:gap-6">
              <span className="font-medium">{t.task}</span>
              <span className="text-muted-foreground">{t.recommendation}</span>
            </li>
          ))}
        </ul>
      </Panel>

      {/* h. First 30 days */}
      <Panel id="first-30-days" title="First 30 days, if hired" description="The same weekly routine every week, one owner per tool, and one number each that shows whether it’s working.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[56rem] text-sm">
            <caption className="sr-only">Weekly routine per tool, owner, number to watch and where it stands today</caption>
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th scope="col" className="py-2 pr-4 font-normal">Tool</th>
                <th scope="col" className="py-2 pr-4 font-normal">Every week</th>
                <th scope="col" className="py-2 pr-4 font-normal">Owner</th>
                <th scope="col" className="py-2 pr-4 font-normal">Number to watch</th>
                <th scope="col" className="py-2 font-normal">Today</th>
              </tr>
            </thead>
            <tbody>
              {routine.map((r) => (
                <tr key={r.tool} className="border-b align-top">
                  <th scope="row" className="py-3 pr-4 text-left font-medium">
                    <A href={r.href}>{r.tool}</A>
                  </th>
                  <td className="max-w-[26rem] py-3 pr-4">{r.week}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{r.owner}</td>
                  <td className="py-3 pr-4">{r.watch}</td>
                  <td className="py-3 text-muted-foreground">{r.now}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Numbers from the latest runs: audit {formatDate(s.audit.date)}, mention gaps {formatDate(s.gaps.date)}, community {formatDate(s.community.date)}
          {s.content.date ? `, content ${formatDate(s.content.date)}` : ""}
          {share?.runLabel ? `, radar run “${share.runLabel}”` : ""}.
        </p>
      </Panel>
    </div>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { AiCrawlerPanel } from "@/components/actions/ai-crawler-panel";
import { AuditControls } from "@/components/actions/audit-controls";
import { FixList } from "@/components/actions/fix-list";
import { IssueTable } from "@/components/actions/issue-table";
import { SampleStrip } from "@/components/actions/sample-strip";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { buildReport, inSentence, NEAR_DUPLICATE, SLOW_MS, THIN_WORDS } from "@/lib/actions/index-audit/issues";
import { aiCrawlerAccess } from "@/lib/actions/index-audit/ai-crawlers";
import { getIndexAudit } from "@/lib/actions/index-audit/read";
import { RunLogDetails } from "@/components/actions/run-log";
import { isAdmin } from "@/lib/admin";
import { parseRobots } from "@/lib/actions/index-audit/robots";
import { getDashboardStats } from "@/lib/data";
import { estimateUrls } from "@/lib/actions/index-audit/sitemap";
import { formatDate, formatTime, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Index health" };

const int = (n: number) => n.toLocaleString("en-US");

const SEARCH_CONSOLE_STEPS = [
  "Open Pages (Indexing report) and export “Crawled – currently not indexed” and “Discovered – currently not indexed” per sitemap, to see which templates Google rejects and how many URLs.",
  "Submit each section's sitemap separately, so Search Console shows indexed vs submitted for /in/, /c/, /company/, /list/ on their own.",
  "Run URL Inspection on 20 sampled URLs from each section to see Google's chosen canonical, last crawl, and whether Googlebot got the page or a challenge.",
  "Check Settings → Crawl stats for 403 and 5xx responses and response time by file type: a spike of 403s would confirm Cloudflare is challenging Googlebot.",
  "Compare indexed counts week by week with the sitemap lastmod dates to see whether pages drop out after a recrawl (thin or duplicate) or after a deploy.",
  "Use the Removals and Manual actions reports to rule out a manual penalty or a stray removal request.",
];

export default async function IndexHealthPage() {
  const [{ result, from, note }, stats, admin] = await Promise.all([getIndexAudit(), getDashboardStats(), isAdmin()]);
  const { meta, pages } = result;
  const crawlers = meta.robots.text ? aiCrawlerAccess(parseRobots(meta.robots.text), meta.site) : null;
  const sov = stats?.ownShare.value;
  const report = buildReport(pages);
  const sections = meta.sections.map((s) => ({ ...s, estimatedUrls: estimateUrls(s) }));
  const listed = sections.reduce((a, s) => a + s.estimatedUrls, 0);
  const anyEstimate = sections.some((s) => !s.exact);
  const when = meta.finishedAt ?? meta.startedAt;

  return (
    <div className="space-y-8">
      <PageHeader
        demo={false}
        title="Index health"
        description="An outside-in check of aeroleads.com: what a crawler sees when it follows the sitemap. Pages that keep getting indexed and deindexed usually send Google mixed or weak signals; this lists them and ranks the fixes."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href="/actions/index-health/export" download>
                <Download aria-hidden /> Export CSV
              </a>
            </Button>
            <Suspense fallback={null}>
              <AuditControls />
            </Suspense>
          </>
        }
      />

      <div className="space-y-2 border-l-2 border-foreground pl-4 text-sm">
        <p>
          <span className="font-medium">This is an outside-in audit.</span> Without Search Console we can’t see Google’s real index, only the signals any crawler sees.
          Numbers are from a sample of <span className="num">{report.sampled}</span> URLs, not the whole site.
        </p>
        <p className="text-muted-foreground">
          Checked on {formatDate(when)} at {formatTime(when)}. {from === "supabase" ? "Loaded from Supabase." : "Loaded from the committed snapshot."}
          {note ? ` ${note}` : ""} Crawled as <span className="num">{meta.userAgent}</span>, at most 1 request per second, following robots.txt.
        </p>
      </div>

      <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pages checked" value={int(report.sampled)} detail={<>Spread across <span className="num">{sections.length}</span> sitemap sections listing {anyEstimate ? "about " : ""}<span className="num">{int(listed)}</span> URLs</>} />
        <StatCard label="Got a bot challenge" value={pct(report.sampled ? report.challenged / report.sampled : 0, 0)} detail={<><span className="num">{report.challenged}</span> of <span className="num">{report.sampled}</span> got Cloudflare’s challenge page instead of content</>} />
        <StatCard label="Readable pages" value={pct(report.sampled ? report.readable / report.sampled : 0, 0)} detail={<><span className="num">{report.readable}</span> of <span className="num">{report.sampled}</span> returned a 200 page we could read</>} />
        <StatCard
          label="Readable with an indexing issue"
          value={report.readable ? pct(report.readableWithIssue / report.readable, 0) : "–"}
          detail={<><span className="num">{report.readableWithIssue}</span> of <span className="num">{report.readable}</span> have an issue that blocks or weakens indexing</>}
        />
      </section>

      <Panel id="coverage" title="What a crawler sees" description="Every sampled URL, by sitemap section. Hover a cell for the URL and its issues.">
        <SampleStrip pages={pages} />
      </Panel>

      {crawlers ? (
        <Panel id="ai-crawlers" title="AI crawler access" description="What aeroleads.com’s robots.txt tells each AI crawler, read during this audit.">
          <AiCrawlerPanel crawlers={crawlers} challenged={report.challenged} sampled={report.sampled} shareOfVoice={sov == null ? null : pct(sov)} />
        </Panel>
      ) : null}

      <Panel id="fixes" title="Top fixes" description="Ranked by sampled pages affected. Each fix comes from an issue in the table below.">
        {report.fixes.length ? <FixList fixes={report.fixes} /> : <p className="text-sm text-muted-foreground">No issues found in this sample.</p>}
      </Panel>

      <Panel
        id="issues"
        title="Issues and likely deindex causes"
        description="Share of the pages each check applies to: all sampled URLs, pages that answered, or readable 200 pages. Example URLs open the live page."
      >
        <div className="space-y-4">
          <IssueTable rows={report.rows.filter((r) => r.affected > 0)} />
          {report.rows.some((r) => r.affected === 0) ? (
            <p className="max-w-[80ch] text-sm text-muted-foreground">
              <span className="text-foreground">Checked, none found:</span> {report.rows.filter((r) => r.affected === 0).map((r) => inSentence(r.def.label)).join("; ")}.
            </p>
          ) : null}
        </div>
      </Panel>

      <Panel id="sitemap" title="Sitemap and robots.txt" description="What the audit read before checking pages.">
        <div className="space-y-6">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {(
              [
                ["robots.txt", meta.robots.fetched ? `HTTP ${meta.robots.status}` : "Not found"],
                ["Crawl-delay for us", meta.robots.crawlDelay === null ? "None" : `${meta.robots.crawlDelay} s`],
                ["Rules for our user agent", String(meta.robots.rules)],
                ["Sitemap lines", String(meta.robots.sitemaps.length)],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="space-y-0.5">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="num">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <caption className="sr-only">Sitemap sections</caption>
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th scope="col" className="py-2 pr-4 font-normal">Section</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">Files read / listed</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">URLs in files read</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">URLs listed</th>
                  <th scope="col" className="py-2 pr-4 text-right font-normal">Robots-blocked</th>
                  <th scope="col" className="py-2 text-right font-normal">Sampled</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((s) => (
                  <tr key={s.name} className="border-b">
                    <th scope="row" className="py-2 pr-4 text-left font-normal">
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="num underline underline-offset-2 hover:no-underline">
                        {s.name}
                      </a>
                    </th>
                    <td className="num py-2 pr-4 text-right">
                      {s.filesRead} / {s.filesListed}
                    </td>
                    <td className="num py-2 pr-4 text-right">{int(s.urlsInFilesRead)}</td>
                    <td className="num py-2 pr-4 text-right">
                      {s.exact ? "" : "≈ "}
                      {int(s.estimatedUrls)}
                    </td>
                    <td className="num py-2 pr-4 text-right">
                      {s.robotsBlocked} <span className="text-muted-foreground">/ {int(s.urlsStored)}</span>
                    </td>
                    <td className="num py-2 text-right">{s.sampled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="max-w-[75ch] text-xs text-muted-foreground">
            Sitemap index files are read in full. Large sections are read in three files (first, middle and last), so “URLs listed” marked ≈ assumes the
            other files are as full as the ones read, plus the last file’s exact count. Up to 1,000 URLs per section are kept, picked in a fixed hash order,
            and the sample is spread evenly across sections from them.
          </p>
        </div>
      </Panel>

      {admin ? (
        <Panel id="run-log" title="Run log" description="Admin only. What the audit did, step by step, including pages that failed and why.">
          <RunLogDetails lines={result.meta.log} />
        </Panel>
      ) : null}

      <Panel id="search-console" title="With Search Console access, I would…" description="The audit above shows signals; Search Console shows Google's verdict.">
        <ol className="list-decimal space-y-2 pl-5 text-sm marker:font-mono marker:text-muted-foreground">
          {SEARCH_CONSOLE_STEPS.map((s) => (
            <li key={s} className="max-w-[75ch] pl-1">
              {s}
            </li>
          ))}
        </ol>
      </Panel>

      <p className="max-w-[80ch] text-xs text-muted-foreground">
        Method: thin = under <span className="num">{THIN_WORDS}</span> words of main text (the &lt;main&gt; element, or the body without nav, header, footer and
        scripts); near-duplicate = at least <span className="num">{Math.round(NEAR_DUPLICATE * 100)}%</span> estimated overlap of 5-word phrases with another
        sampled page in the same section; slow = over <span className="num">{SLOW_MS / 1000}</span> s to first byte. Redirects are followed by hand, up to five hops,
        each one counted as a request. Pages behind a bot challenge are not retried with another user agent.
      </p>
    </div>
  );
}

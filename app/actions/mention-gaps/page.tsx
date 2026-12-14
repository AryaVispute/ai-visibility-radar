import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { BrandBars } from "@/components/actions/mention-gaps/brand-bars";
import { MentionGapsControls } from "@/components/actions/mention-gaps/controls";
import { DraftList } from "@/components/actions/mention-gaps/draft-list";
import { OpportunityTable } from "@/components/actions/mention-gaps/opportunity-table";
import { PageHeader } from "@/components/dashboard/page-header";
import { Panel } from "@/components/dashboard/panel";
import { StatCard } from "@/components/dashboard/stat-card";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/admin";
import { getGapPrivates, getMentionGaps } from "@/lib/actions/mention-gaps/read";
import { buildGapReport, FETCH_STATUS_LABEL, filterOpportunities, type GapFilter } from "@/lib/actions/mention-gaps/report";
import type { PageType } from "@/lib/actions/mention-gaps/types";
import { formatDate, formatTime, pct } from "@/lib/format";
import { BRANDS, OWN_BRAND, type Brand } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mention gaps" };

const TYPES: PageType[] = ["listicle", "comparison", "review", "directory", "other"];
const PAID_STEPS = [
  "Pull every page linking to Apollo, Lusha, ZoomInfo, Hunter and RocketReach (Ahrefs or Semrush backlinks), keep the editorial ones, and check them for AeroLeads the same way.",
  "Track 100+ US keywords instead of a couple of dozen, including long-tail ones per role (recruiters, SDRs, agencies) and per use (phone numbers, LinkedIn, bulk lists).",
  "Go 30 to 50 results deep per keyword, not 10, where smaller blogs are easier to get into.",
  "Use each page's estimated traffic and domain rating to rank pitches by how many readers (and AI crawlers) they reach.",
  "Re-run monthly and alert when a listicle adds a competitor or drops one, which is the best moment to pitch.",
];

function first(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

function chipHref(params: URLSearchParams, key: string, value: string | null) {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  const qs = next.toString();
  return `/actions/mention-gaps${qs ? `?${qs}` : ""}#opportunities`;
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn("rounded-full border px-3 py-1 text-xs transition-colors", active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-hover hover:text-foreground")}
    >
      {children}
    </Link>
  );
}

export default async function MentionGapsPage({ searchParams }: PageProps<"/actions/mention-gaps">) {
  const sp = await searchParams;
  const typeParam = first(sp.type);
  const compParam = first(sp.competitor);
  const siteParam = first(sp.site);
  const filter: GapFilter = {
    site: siteParam === "independent" || siteParam === "vendor" ? siteParam : null,
    type: TYPES.includes(typeParam as PageType) ? (typeParam as PageType) : null,
    competitor: BRANDS.includes(compParam as Brand) && compParam !== OWN_BRAND ? (compParam as Brand) : null,
  };
  const params = new URLSearchParams();
  if (filter.type) params.set("type", filter.type);
  if (filter.competitor) params.set("competitor", filter.competitor);
  if (filter.site) params.set("site", filter.site);

  const [{ result, from, note }, admin] = await Promise.all([getMentionGaps(), isAdmin()]);
  const { meta, pages } = result;
  const report = buildGapReport(pages);
  const priv = admin ? await getGapPrivates(meta.id, from) : null;
  const shown = filterOpportunities(report.opportunities, filter);
  const topCompetitors = report.brandCounts.filter((b) => b.brand !== OWN_BRAND && b.pages > 0).slice(0, 3);
  const when = meta.finishedAt ?? meta.startedAt;
  const hasRun = pages.length > 0;

  return (
    <div className="space-y-8">
      <PageHeader
        demo={false}
        title="Mention gaps"
        description="US web pages that recommend AeroLeads’ competitors but not AeroLeads. These are the pages buyers read and AI models learn from, so each one is a pitch to get included."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href="/actions/mention-gaps/export" download>
                <Download aria-hidden /> Export CSV
              </a>
            </Button>
            <Suspense fallback={null}>
              <MentionGapsControls />
            </Suspense>
          </>
        }
      />

      <div className="space-y-2 border-l-2 border-foreground pl-4 text-sm">
        <p>
          <span className="font-medium">Nothing here is sent.</span> The tool finds pages and drafts pitches; a person reviews and sends them. Authors and contact
          links are shown only when the page itself publishes them, and only to admins.
        </p>
        {hasRun ? (
          <p className="text-muted-foreground">
            Run on {formatDate(when)} at {formatTime(when)}: <span className="num">{meta.queriesUsed}</span> Google searches (US, via Serper),{" "}
            <span className="num">{meta.resultsSeen}</span> results. {from === "supabase" ? "Loaded from Supabase." : "Loaded from the committed snapshot."}
            {note ? ` ${note}` : ""} Pages read as <span className="num">{meta.userAgent}</span>, at most 1 request per second per site, following robots.txt.
          </p>
        ) : null}
      </div>

      {!hasRun ? (
        <p className="text-sm text-muted-foreground">No run yet. Run npm run actions:mention-gaps, or use Run as admin.</p>
      ) : (
        <>
          <section aria-label="Summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Pages checked" value={report.readable} detail={<>Read from <span className="num">{report.fetched}</span> result pages; the rest were blocked or failed</>} />
            <StatCard
              label="Missing AeroLeads"
              value={report.withCompetitors ? pct(report.missing / report.withCompetitors, 0) : "–"}
              detail={<><span className="num">{report.missing}</span> of <span className="num">{report.withCompetitors}</span> pages that list competitors don’t mention AeroLeads</>}
            />
            <StatCard label="Mention AeroLeads" value={report.withAeroLeads} detail={<>of <span className="num">{report.readable}</span> pages read</>} />
            <StatCard
              label="Top competitors present"
              value={topCompetitors[0]?.brand ?? "–"}
              detail={topCompetitors.map((c, i) => (
                <span key={c.brand}>
                  {i > 0 ? ", " : ""}
                  {c.brand} <span className="num">{c.pages}</span>
                </span>
              ))}
            />
          </section>

          <Panel id="brands" title="Who these pages list" description="Pages read that name each brand. AeroLeads is the solid bar.">
            <BrandBars counts={report.brandCounts} total={report.readable} />
          </Panel>

          <Panel id="opportunities" title={`Top ${report.opportunities.length} opportunities`} description="Pages that list competitors but not AeroLeads, scored by competitors listed, Google position and page type. “Vendor blog” means another sales-tool company wrote the list and includes its own product; those score 20 points lower because they’re harder to get into.">
            <div className="mb-5 flex flex-wrap gap-x-6 gap-y-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Page type">
                <span className="text-xs text-muted-foreground">Type</span>
                <Chip href={chipHref(params, "type", null)} active={!filter.type}>All</Chip>
                {TYPES.filter((t) => report.opportunities.some((o) => o.pageType === t)).map((t) => (
                  <Chip key={t} href={chipHref(params, "type", t)} active={filter.type === t}>
                    {t}
                  </Chip>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Site">
                <span className="text-xs text-muted-foreground">Site</span>
                <Chip href={chipHref(params, "site", null)} active={!filter.site}>All</Chip>
                <Chip href={chipHref(params, "site", "independent")} active={filter.site === "independent"}>Independent</Chip>
                <Chip href={chipHref(params, "site", "vendor")} active={filter.site === "vendor"}>Vendor blog</Chip>
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lists competitor">
                <span className="text-xs text-muted-foreground">Lists</span>
                <Chip href={chipHref(params, "competitor", null)} active={!filter.competitor}>Any</Chip>
                {BRANDS.filter((b) => b !== OWN_BRAND && report.opportunities.some((o) => o.competitors.includes(b))).map((b) => (
                  <Chip key={b} href={chipHref(params, "competitor", b)} active={filter.competitor === b}>
                    {b}
                  </Chip>
                ))}
              </div>
            </div>
            <OpportunityTable pages={shown} privates={priv?.privates ?? null} />
            {!admin ? <p className="mt-4 text-xs text-muted-foreground">Authors, contact links and pitch drafts are visible to admins only.</p> : null}
          </Panel>

          {priv ? (
            <Panel id="drafts" title="Pitch drafts" description={`Admin only (from ${priv.source}). Written by a free model from the article’s title, the tools it lists and the AeroLeads facts below; checked, never sent. Read every draft before using it.`}>
              <DraftList pages={report.opportunities} privates={priv.privates} facts={meta.facts} />
            </Panel>
          ) : null}

          <Panel id="all-pages" title="Every page checked" description="All result pages, including ones that already mention AeroLeads and ones we couldn’t read.">
            <details>
              <summary className="cursor-pointer text-sm">
                Show <span className="num">{pages.length}</span> pages
                {report.skipped.length ? (
                  <span className="text-muted-foreground">
                    {" "}(not read: {report.skipped.map((s) => `${s.count} ${FETCH_STATUS_LABEL[s.status].toLowerCase()}`).join(", ")})
                  </span>
                ) : null}
              </summary>
              <ul className="mt-4 divide-y border-y text-sm">
                {[...pages].sort((a, b) => a.bestPosition - b.bestPosition).map((p) => (
                  <li key={p.url} className="grid gap-1 py-2 md:grid-cols-[1fr_10rem_14rem] md:gap-4">
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="truncate underline underline-offset-2 hover:no-underline">
                      {p.title ?? p.searchTitle}
                    </a>
                    <span className="text-muted-foreground">{FETCH_STATUS_LABEL[p.fetchStatus]}</span>
                    <span className="num text-xs text-muted-foreground">
                      {p.fetchStatus === "ok" ? (p.aeroleadsPresent ? "AeroLeads listed" : `${p.competitors.length} competitors, no AeroLeads`) : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </Panel>

          <Panel id="keywords" title="Searches" description="Google, US results, top 10 each. Gap questions come from the radar’s latest run: questions where AI answers recommended competitors and not AeroLeads.">
            <ul className="grid gap-x-8 gap-y-1 text-sm md:grid-cols-2">
              {meta.keywords.map((k) => (
                <li key={k.text} className="flex items-baseline justify-between gap-3 border-b py-1.5">
                  <span>{k.text}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{k.source === "gap" ? "radar gap" : "buyer search"}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}

      <Panel id="paid" title="With Ahrefs or a paid search API, I would…" description={`This prototype stays at $0: ${meta.queriesUsed || "up to 20"} searches, top 10 results, no backlink data.`}>
        <ol className="list-decimal space-y-2 pl-5 text-sm marker:font-mono marker:text-muted-foreground">
          {PAID_STEPS.map((s) => (
            <li key={s} className="max-w-[75ch] pl-1">
              {s}
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}

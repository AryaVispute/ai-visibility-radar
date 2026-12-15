import { BentoGrid, BentoGridItem } from "@/components/ui/bento-grid";
import type { ActionsSummary } from "@/lib/actions/summary";
import { pct } from "@/lib/format";
import { cn } from "@/lib/utils";

/* Each card's picture is drawn from its real data; the hover motion is CSS only and
   switched off for reduced motion. Pictures are decorative: the numbers are in the text. */

function Figure({ value, unit }: { value: string; unit: React.ReactNode }) {
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
      <span className="font-mono text-3xl font-medium tracking-tight text-foreground tabular-nums">
        {value}
      </span>
      <span>{unit}</span>
    </p>
  );
}

function Open({ children }: { children: React.ReactNode }) {
  return (
    <p className="mt-3 text-sm underline decoration-1 underline-offset-4 group-hover/bento:no-underline">
      {children}
    </p>
  );
}

/** Sampled generated pages as squares: solid = got a bot challenge. A scan line sweeps on hover. */
function CrawlPicture({
  total,
  challenged,
}: {
  total: number;
  challenged: number;
}) {
  const scale = total > 96 ? total / 48 : 1;
  const squares = Math.round(total / scale);
  const filled = Math.round(challenged / scale);
  return (
    <div aria-hidden className="relative overflow-hidden rounded-md border p-4">
      <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-1">
        {Array.from({ length: squares }, (_, i) => (
          <span
            key={i}
            className={cn(
              "aspect-square rounded-[2px] border border-foreground/70",
              i < filled && "bg-foreground",
            )}
          />
        ))}
      </div>
      <span className="pointer-events-none absolute inset-y-0 left-0 w-px bg-foreground opacity-0 transition-[left,opacity] duration-[1200ms] ease-linear motion-safe:group-hover/bento:left-[calc(100%-1px)] motion-safe:group-hover/bento:opacity-100" />
      {scale > 1 ? (
        <p className="mt-2 text-[0.6875rem] text-muted-foreground">
          1 square ≈ {Math.round(scale)} pages
        </p>
      ) : null}
    </div>
  );
}

/** Real list titles that skip AeroLeads; the empty slot fills in on hover. */
function GapPicture({ titles }: { titles: string[] }) {
  return (
    <ul aria-hidden className="space-y-1.5">
      {titles.map((t, i) => (
        <li
          key={t}
          className="flex items-center gap-2 rounded-md border px-3 py-2 text-xs"
        >
          <span className="min-w-0 flex-1 truncate">{t}</span>
          <span
            className="shrink-0 rounded-sm border border-dashed border-foreground/50 px-1.5 py-0.5 text-[0.6875rem] text-transparent transition-colors duration-300 group-hover/bento:border-solid group-hover/bento:border-foreground group-hover/bento:text-foreground"
            style={{ transitionDelay: `${i * 90}ms` }}
          >
            AeroLeads
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Real thread titles; a reply line appears under the first one on hover. */
function ThreadPicture({
  threads,
}: {
  threads: { title: string; where: string }[];
}) {
  return (
    <ul aria-hidden className="space-y-1.5">
      {threads.map((t, i) => (
        <li key={t.title} className="rounded-md border px-3 py-2 text-xs">
          <span className="line-clamp-1">{t.title}</span>
          <span className="text-[0.6875rem] text-muted-foreground">
            {t.where}
          </span>
          {i === 0 ? (
            <span className="grid grid-rows-[0fr] transition-[grid-template-rows] duration-300 motion-safe:group-hover/bento:grid-rows-[1fr] motion-reduce:grid-rows-[1fr]">
              <span className="overflow-hidden">
                <span className="mt-2 block border-l-2 border-foreground pl-2 text-[0.6875rem]">
                  Reply drafted, with a disclosure line
                </span>
              </span>
            </span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

const FORMATS = [
  "LinkedIn post",
  "YouTube short",
  "Blog outline",
  "Reddit answer",
];

/** Today's 5 best content ideas with their scores (read out); the 4 draft formats switch on in turn on hover. */
function ContentPicture({
  topics,
}: {
  topics: { label: string; score: number }[];
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div>
        <p className="mb-2 text-xs font-medium">Today’s 5 best content ideas</p>
        <ol className="space-y-2">
          {topics.map((t) => (
            <li key={t.label} className="text-xs">
              <span className="flex justify-between gap-2">
                <span className="truncate">{t.label}</span>
                <span className="font-mono tabular-nums">
                  {t.score}
                  <span className="sr-only"> out of 100</span>
                </span>
              </span>
              <span
                aria-hidden
                className="mt-1 block h-1.5 rounded-sm bg-[var(--chart-5)]"
              >
                <span
                  className="block h-full rounded-sm bg-foreground"
                  style={{ width: `${t.score}%` }}
                />
              </span>
            </li>
          ))}
        </ol>
      </div>
      <ul aria-hidden className="grid grid-cols-2 gap-1.5 self-start">
        {FORMATS.map((f, i) => (
          <li
            key={f}
            className="rounded-sm border px-2 py-1.5 text-[0.6875rem] transition-colors duration-200 group-hover/bento:border-foreground group-hover/bento:bg-foreground group-hover/bento:text-background"
            style={{ transitionDelay: `${i * 110}ms` }}
          >
            {f}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActionBento({ s }: { s: ActionsSummary }) {
  const challengedShare = s.audit.programmatic
    ? pct(s.audit.programmaticChallenged / s.audit.programmatic, 0)
    : "–";
  const missShare = s.gaps.withCompetitors
    ? pct(s.gaps.missing / s.gaps.withCompetitors, 0)
    : "–";
  const threads = s.community.top
    .slice(0, 2)
    .map((t) => ({
      title: t.title,
      where: t.platform === "reddit" ? (t.community ?? "Reddit") : "Quora",
    }));
  const topics = s.content.top
    .slice(0, 5)
    .map((t) => ({ label: t.label, score: Math.round(t.score) }));

  return (
    <BentoGrid className="md:auto-rows-[minmax(21rem,auto)]">
      <BentoGridItem
        className="md:col-span-2"
        href="/actions/index-health"
        header={
          <CrawlPicture
            total={s.audit.programmatic}
            challenged={s.audit.programmaticChallenged}
          />
        }
        title="Index health"
        description="Checks whether search engines and AI crawlers can read aeroleads.com, the way a crawler sees it."
        footer={
          <>
            <Figure
              value={challengedShare}
              unit={
                <>
                  of sampled generated pages showed crawlers a bot challenge (
                  <span className="font-mono tabular-nums">
                    {s.audit.programmaticChallenged}
                  </span>{" "}
                  of{" "}
                  <span className="font-mono tabular-nums">
                    {s.audit.programmatic}
                  </span>
                  )
                </>
              }
            />
            <Open>Open the audit</Open>
          </>
        }
      />
      <BentoGridItem
        href="/actions/mention-gaps"
        header={
          <GapPicture titles={s.gaps.top.slice(0, 3).map((t) => t.title)} />
        }
        title="Mention gaps"
        description="Finds the Google lists of tools that name competitors and leave AeroLeads out."
        footer={
          <>
            <Figure value={missShare} unit="of those lists skip AeroLeads" />
            <Open>Open the list</Open>
          </>
        }
      />
      <BentoGridItem
        href="/actions/community"
        header={<ThreadPicture threads={threads} />}
        title="Community"
        description="Finds recent Reddit and Quora threads where people ask which tool to use."
        footer={
          <>
            <Figure
              value={String(s.community.buying)}
              unit="threads asking for a tool"
            />
            <Open>Open the threads</Open>
          </>
        }
      />
      <BentoGridItem
        className="md:col-span-2"
        href="/actions/content"
        header={<ContentPicture topics={topics} />}
        title="Content engine"
        description="Turns what buyers search, watch and ask today into scored topics, with four drafts for each of the best five."
        footer={
          <>
            <Figure
              value={String(s.content.topics)}
              unit={
                <>
                  topics today, from{" "}
                  <span className="font-mono tabular-nums">
                    {s.content.signals}
                  </span>{" "}
                  signals
                </>
              }
            />
            <Open>Open today’s ideas</Open>
          </>
        }
      />
    </BentoGrid>
  );
}

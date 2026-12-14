import { ISSUE_BY_CODE } from "@/lib/actions/index-audit/issues";
import type { AuditedPage } from "@/lib/actions/index-audit/types";
import { cn } from "@/lib/utils";

type Cell = "clean" | "issue" | "challenged" | "blocked" | "error";

function cellOf(p: AuditedPage): Cell {
  if (p.status === "challenged") return "challenged";
  if (p.status === "blocked_robots") return "blocked";
  if (p.status === "error") return "error";
  return p.issues.some((c) => ["blocks", "weakens"].includes(ISSUE_BY_CODE.get(c)?.severity ?? "")) ? "issue" : "clean";
}

/** Shape, not just shade: each state has its own fill pattern so it reads without colour. */
const CELL_CLASS: Record<Cell, string> = {
  clean: "bg-foreground",
  issue: "bg-[linear-gradient(to_top,var(--foreground)_50%,transparent_50%)] border border-foreground",
  challenged: "border border-foreground/60 bg-[repeating-linear-gradient(135deg,var(--muted-foreground)_0_1px,transparent_1px_4px)]",
  blocked: "border border-dashed border-foreground/60",
  error: "border border-foreground/60 bg-[linear-gradient(135deg,transparent_45%,var(--foreground)_45%,var(--foreground)_55%,transparent_55%)]",
};

export const CELL_LABEL: Record<Cell, string> = {
  clean: "Readable, no indexing issue",
  issue: "Readable, has an indexing issue",
  challenged: "Bot challenge, couldn't see the page",
  blocked: "Blocked by robots.txt, not fetched",
  error: "Failed to load",
};

function Swatch({ cell, className }: { cell: Cell; className?: string }) {
  return <span aria-hidden className={cn("inline-block size-3 shrink-0 rounded-[2px]", CELL_CLASS[cell], className)} />;
}

/**
 * One cell per sampled URL, a row per sitemap section. The page's signature:
 * how much of the site a crawler could actually see, at a glance.
 */
export function SampleStrip({ pages }: { pages: AuditedPage[] }) {
  const sections = [...new Set(pages.map((p) => p.section))];
  const totals = new Map<Cell, number>();
  for (const p of pages) totals.set(cellOf(p), (totals.get(cellOf(p)) ?? 0) + 1);
  const legend = (Object.keys(CELL_LABEL) as Cell[]).filter((c) => totals.get(c));

  return (
    <div className="space-y-6">
      <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Legend">
        {legend.map((c) => (
          <li key={c} className="flex items-center gap-2">
            <Swatch cell={c} />
            <span>{CELL_LABEL[c]}</span>
            <span className="num text-muted-foreground">{totals.get(c)}</span>
          </li>
        ))}
      </ul>
      <div className="space-y-4">
        {sections.map((section) => {
          const rows = pages.filter((p) => p.section === section).sort((a, b) => a.sampleRank - b.sampleRank);
          const counts = new Map<Cell, number>();
          for (const p of rows) counts.set(cellOf(p), (counts.get(cellOf(p)) ?? 0) + 1);
          const summary = (Object.keys(CELL_LABEL) as Cell[])
            .filter((c) => counts.get(c))
            .map((c) => `${counts.get(c)} ${CELL_LABEL[c].toLowerCase()}`)
            .join(", ");
          return (
            <div key={section} className="grid gap-2 border-t pt-4 md:grid-cols-[13rem_1fr] md:gap-6">
              <div>
                <p className="num text-sm font-medium">{section}</p>
                <p className="text-xs text-muted-foreground">
                  <span className="num">{rows.length}</span> sampled
                </p>
              </div>
              <div>
                <p className="sr-only">
                  {section}: {summary}.
                </p>
                <div aria-hidden className="flex flex-wrap gap-1">
                  {rows.map((p) => (
                    <span key={p.url} title={`${p.url}\n${CELL_LABEL[cellOf(p)]}${p.issues.length ? `\n${p.issues.map((c) => ISSUE_BY_CODE.get(c)?.label).join("\n")}` : ""}`}>
                      <Swatch cell={cellOf(p)} className="size-3.5" />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

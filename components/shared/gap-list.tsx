import Link from "next/link";
import type { GapItem } from "@/lib/metrics";
import { CategoryTag } from "./category-tag";
import { cn } from "@/lib/utils";

interface GapListProps {
  items: GapItem[];
  /** When set, each gap links to its evidence in this run. Omit on public pages. */
  runId?: string;
  limit?: number;
  className?: string;
}

/** Prompts where ≥2 competitors are recommended but AeroLeads is not. */
export function GapList({ items, runId, limit, className }: GapListProps) {
  const shown = limit ? items.slice(0, limit) : items;
  return (
    <ol className={cn("divide-y border-y", className)}>
      {shown.map((gap) => {
        const text = <span className="text-[15px] leading-snug">{gap.prompt.text}</span>;
        return (
          <li key={gap.prompt.id} className="grid gap-3 py-4 md:grid-cols-[1fr_auto] md:items-start md:gap-8">
            <div className="space-y-2">
              {runId ? (
                <Link href={`/dashboard/runs/${runId}?prompt=${gap.prompt.id}`} className="rounded-sm underline-offset-4 hover:underline">
                  {text}
                </Link>
              ) : (
                text
              )}
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                <CategoryTag category={gap.prompt.category} />
                <span>Recommended instead:</span>
                <span className="text-foreground">
                  {gap.competitors.slice(0, 4).map((c, i) => (
                    <span key={c.brand}>
                      {i > 0 ? ", " : ""}
                      {c.brand} <span className="num text-muted-foreground">×{c.count}</span>
                    </span>
                  ))}
                </span>
              </p>
            </div>
            <div className="flex items-baseline gap-2 md:flex-col md:items-end md:gap-0.5">
              <span className="num text-lg font-medium">
                {gap.gapResponses.length}/{gap.totalResponses}
              </span>
              <span className="text-xs text-muted-foreground">answers missing AeroLeads</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

import { isLowSample } from "@/lib/metrics";
import { cn } from "@/lib/utils";

/**
 * The n behind a number, printed next to it. Below 5 it adds a dashed
 * "low sample" tag so a small count never reads like a firm result.
 */
export function SampleSize({ n, unit, className }: { n: number; unit?: string; className?: string }) {
  const low = isLowSample(n);
  return (
    <span className={cn("inline-flex flex-wrap items-baseline gap-1.5 text-xs text-muted-foreground", className)}>
      <span className="num">
        n = {n}
        {unit ? ` ${unit}` : ""}
      </span>
      {low ? (
        <span className="rounded-sm border border-dashed border-foreground/50 px-1 text-[0.6875rem] leading-4 text-foreground" title="Fewer than 5 observations: treat as anecdotal">
          low sample
        </span>
      ) : null}
    </span>
  );
}

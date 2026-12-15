import type { ScoreParts } from "@/lib/actions/content/types";
import { cn } from "@/lib/utils";

/** The five parts of a topic's score, in the order they're added, with their maximum. */
export const PARTS: { key: keyof ScoreParts; label: string; max: number; tone: string }[] = [
  { key: "sources", label: "Sources", max: 30, tone: "bg-foreground" },
  { key: "volume", label: "Volume", max: 20, tone: "bg-foreground/70" },
  { key: "recency", label: "Recency", max: 20, tone: "bg-foreground/45" },
  { key: "competitors", label: "Competitors", max: 15, tone: "bg-foreground/25" },
  { key: "aeroleadsMissing", label: "AeroLeads missing", max: 15, tone: "bg-foreground/12" },
];

/**
 * A topic's score as one bar out of 100: each part is a segment, labelled underneath
 * with its value (never shade alone), then the learned weight when it isn't 1.
 */
export function ScoreBar({ parts, base, weight, score, compact = false }: { parts: ScoreParts; base: number; weight: number; score: number; compact?: boolean }) {
  const summary = PARTS.map((p) => `${p.label} ${parts[p.key]} of ${p.max}`).join(", ");
  return (
    <figure className="space-y-2" aria-label={`Score ${score}: ${summary}${weight !== 1 ? `, times learned weight ${weight}` : ""}`}>
      <div className="flex items-center gap-3">
        <div className="flex h-2.5 flex-1 overflow-hidden rounded-[2px] border" aria-hidden>
          {PARTS.map((p) => (
            <span key={p.key} className={cn("h-full border-r border-background last:border-r-0", p.tone)} style={{ width: `${parts[p.key]}%` }} />
          ))}
        </div>
        <span className="num w-24 shrink-0 text-right text-sm">
          {weight !== 1 ? (
            <>
              <span className="text-muted-foreground">
                {base} × {weight} ={" "}
              </span>
              {score}
            </>
          ) : (
            score
          )}
        </span>
      </div>
      {compact ? null : (
        <figcaption className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-5">
          {PARTS.map((p) => (
            <span key={p.key} className="flex items-center gap-1.5">
              <span aria-hidden className={cn("size-2 shrink-0 rounded-[1px] border", p.tone)} />
              {p.label} <span className="num text-foreground">{parts[p.key]}</span>
            </span>
          ))}
        </figcaption>
      )}
    </figure>
  );
}

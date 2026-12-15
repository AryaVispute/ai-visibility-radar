import Link from "next/link";
import { KIND_LABEL, SOURCE_LABEL } from "@/lib/actions/content/topics";
import type { Topic } from "@/lib/actions/content/types";
import { ScoreBar } from "./score-bar";

/**
 * The ranked content ideas. Each opens with a real question buyers asked (quoted as
 * the source returned it), then the topic, where it came from, and its score.
 */
export function IdeaList({ topics, compact = false }: { topics: Topic[]; compact?: boolean }) {
  return (
    <ol className="divide-y border-y">
      {topics.map((t) => (
        <li key={t.key} className="grid gap-x-6 gap-y-3 py-5 md:grid-cols-[2.5rem_1fr]">
          <span className="num text-3xl leading-none text-muted-foreground md:pt-0.5" aria-label={`Rank ${t.rank}`}>
            {t.rank}
          </span>
          <div className="min-w-0 space-y-3">
            <div className="space-y-1">
              <h3 className="text-lg font-semibold leading-snug tracking-tight">
                {compact ? (
                  <Link href={`/actions/content#topic-${t.rank}`} className="underline-offset-4 hover:underline">
                    {t.label}
                  </Link>
                ) : (
                  t.label
                )}
              </h3>
              {t.examples[0] ? <p className="max-w-[68ch] text-sm">“{t.examples[0]}”</p> : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {KIND_LABEL[t.kind]}, <span className="num">{t.signalCount}</span> signals from {t.sources.map((s) => SOURCE_LABEL[s]).join(", ")}
              {t.competitors.length ? <>; names {t.competitors.join(", ")}</> : null}
              {t.aeroleadsMissing ? "; AeroLeads not named" : "; AeroLeads named"}
            </p>
            <ScoreBar parts={t.parts} base={t.base} weight={t.weight} score={t.score} compact={compact} />
          </div>
        </li>
      ))}
    </ol>
  );
}

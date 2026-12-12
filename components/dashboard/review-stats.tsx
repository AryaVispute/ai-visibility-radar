import { SampleSize } from "@/components/shared/sample-size";
import { pct } from "@/lib/format";
import type { Ratio, ReviewStats } from "@/lib/review";

function Figure({ label, ratio, explain }: { label: string; ratio: Ratio; explain: string }) {
  return (
    <div className="bg-background p-5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-3 space-y-1.5">
        <p className="num text-4xl font-medium leading-none tracking-tight">{ratio.value === null ? "—" : pct(ratio.value, 0)}</p>
        <p className="num text-sm">
          {ratio.hits} of {ratio.n}
        </p>
        <p className="text-xs text-muted-foreground">{explain}</p>
        <SampleSize n={ratio.n} />
      </dd>
    </div>
  );
}

/** Precision, recall and classification accuracy with the counts behind them. */
export function ReviewStatsStrip({ stats }: { stats: ReviewStats }) {
  return (
    <section aria-label="Extraction accuracy" className="space-y-3">
      <dl className="grid gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-3">
        <Figure label="Precision" ratio={stats.precision} explain="Extracted brands that really are mentions." />
        <Figure label="Recall" ratio={stats.recall} explain="Real mentions the extraction found." />
        <Figure label="Classification accuracy" ratio={stats.classification} explain="Real mentions given the right type." />
      </dl>
      <p className="text-sm text-muted-foreground">
        Reviewed <span className="num text-foreground">{stats.reviewedAnswers}</span> of <span className="num">{stats.answers}</span> answers and{" "}
        <span className="num text-foreground">{stats.reviewedMentions}</span> of <span className="num">{stats.mentionsInSample}</span> extracted mentions:{" "}
        <span className="num">{stats.correct}</span> correct, <span className="num">{stats.wrongType}</span> wrong type, <span className="num">{stats.wrong}</span> not a
        mention, <span className="num">{stats.missed}</span> missed.
      </p>
    </section>
  );
}

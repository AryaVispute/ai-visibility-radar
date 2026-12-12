import type { RunProgress } from "@/lib/runner";

/** Live progress for a run being processed: a 1px-bordered bar with counts printed. */
export function RunProgressPanel({ progress, running, note }: { progress: RunProgress | null; running: boolean; note?: string }) {
  const total = progress?.total ?? 0;
  const done = progress?.done ?? 0;
  const ratio = total > 0 ? done / total : 0;
  const title = !progress ? "Starting run…" : running ? "Run in progress" : progress.status === "completed" ? "Run finished" : progress.runError ? "Run stopped" : "Run paused";
  return (
    <section aria-live="polite" className="space-y-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <p className="num text-sm">
          {done} of {total} tasks
        </p>
      </div>
      <div
        role="progressbar"
        aria-label="Tasks done"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="h-2 overflow-hidden rounded-full border"
      >
        <div className="h-full bg-foreground motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
      {progress ? (
        <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {[
            ["Answered", progress.ok],
            ["Errors", progress.error],
            ["Skipped", progress.skipped],
            ["Remaining", progress.remaining],
          ].map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="num">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {progress?.runError ? <p className="text-sm font-medium">{progress.runError}. No further requests were sent.</p> : null}
      {note ? <p className="text-sm text-muted-foreground">{note}</p> : null}
    </section>
  );
}

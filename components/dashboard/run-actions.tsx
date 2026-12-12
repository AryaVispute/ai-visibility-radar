"use client";

import { Play, RotateCcw } from "lucide-react";
import { RunProgressPanel } from "@/components/dashboard/run-progress";
import { DisabledHint, type RunBlocker } from "@/components/dashboard/start-run-button";
import { useRunLoop } from "@/components/dashboard/use-run-loop";
import { Button } from "@/components/ui/button";

interface RunActionsProps {
  runId: string;
  blocker: RunBlocker;
  /** Tasks without a response yet. */
  remaining: number;
  skipped: number;
  /** Set when the run stopped for good (e.g. paid usage detected). */
  stopped: boolean;
}

/** Continue an unfinished run, or retry tasks skipped at a daily limit. */
export function RunActions({ runId, blocker, remaining, skipped, stopped }: RunActionsProps) {
  const { running, progress, process } = useRunLoop();
  if (stopped || (remaining === 0 && skipped === 0 && !progress)) return null;

  const controls = (
    <div className="flex flex-wrap gap-2">
      {remaining > 0 ? (
        <Button disabled={!!blocker || running} onClick={() => process(runId)}>
          <Play aria-hidden /> {running ? "Running…" : "Continue run"}
        </Button>
      ) : null}
      {skipped > 0 ? (
        <Button variant="outline" disabled={!!blocker || running} onClick={() => process(runId, { resumeSkipped: true })}>
          <RotateCcw aria-hidden /> Retry skipped <span className="num">({skipped})</span>
        </Button>
      ) : null}
    </div>
  );

  return (
    <div className="space-y-4">
      {blocker ? <DisabledHint hint={blocker}>{controls}</DisabledHint> : controls}
      {running || progress ? (
        <RunProgressPanel progress={progress} running={running} note={running ? "Keep this page open. Leaving pauses the run." : undefined} />
      ) : null}
    </div>
  );
}

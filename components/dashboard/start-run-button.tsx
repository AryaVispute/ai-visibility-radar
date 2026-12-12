"use client";

import Link from "next/link";
import { Play } from "lucide-react";
import { useId, useState } from "react";
import { RunProgressPanel } from "@/components/dashboard/run-progress";
import { useRunLoop } from "@/components/dashboard/use-run-loop";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Why runs can't start here, or null when they can. */
export type RunBlocker = string | null;

function DisabledHint({ hint, children }: { hint: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Disabled buttons don't receive pointer or focus events, so the wrapper carries the tooltip. */}
        <span tabIndex={0} className="inline-flex rounded-lg" aria-describedby={id}>
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent id={id}>{hint}</TooltipContent>
    </Tooltip>
  );
}

/** "Start new run" with a dry-run option, and live progress while it runs. Admins only. */
export function StartRunControls({ blocker }: { blocker: RunBlocker }) {
  const [dryRun, setDryRun] = useState(true);
  const [runId, setRunId] = useState<string | null>(null);
  const { running, progress, start } = useRunLoop();
  const checkboxId = useId();

  const button = (
    <Button disabled={!!blocker || running} aria-disabled={!!blocker || running} onClick={async () => setRunId(await start(dryRun))}>
      <Play aria-hidden /> {running ? "Running…" : "Start new run"}
    </Button>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-end gap-4">
        <label htmlFor={checkboxId} className="flex items-center gap-2 text-sm">
          <input
            id={checkboxId}
            type="checkbox"
            className="size-4 accent-foreground"
            checked={dryRun}
            disabled={!!blocker || running}
            onChange={(e) => setDryRun(e.target.checked)}
          />
          Dry run <span className="num text-muted-foreground">(2 prompts × 2 models)</span>
        </label>
        {blocker ? <DisabledHint hint={blocker}>{button}</DisabledHint> : button}
      </div>
      {running || progress ? (
        <RunProgressPanel
          progress={progress}
          running={running}
          note={running ? "Keep this page open. Leaving pauses the run; continue it from the run's page." : undefined}
        />
      ) : null}
      {!running && runId ? (
        <p className="text-sm">
          <Link href={`/dashboard/runs/${runId}`} className="font-medium underline underline-offset-4">
            View answers from this run
          </Link>
        </p>
      ) : null}
    </div>
  );
}

export { DisabledHint };

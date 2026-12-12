"use client";

import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Disabled until the backend can execute runs. */
export function StartRunButton() {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {/* Disabled buttons don't receive pointer or focus events, so the wrapper carries the tooltip. */}
        <span tabIndex={0} className="inline-flex rounded-lg" aria-describedby="start-run-hint">
          <Button disabled aria-disabled>
            <Play aria-hidden /> Start new run
          </Button>
        </span>
      </TooltipTrigger>
      <TooltipContent id="start-run-hint">Coming soon</TooltipContent>
    </Tooltip>
  );
}

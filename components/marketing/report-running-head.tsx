"use client";

import { RunningHead } from "@/components/running-head";
import { useIsDark } from "@/components/shared/use-is-dark";

/**
 * RunningHead for the report, shown below 1024px only: on desktop the
 * ChapterRail already shows the current section.
 */
export function ReportRunningHead({ top }: { top: number }) {
  const dark = useIsDark();
  return (
    <div className="lg:hidden">
      <RunningHead
        title="AI visibility report"
        top={top}
        color={dark ? "#ffffff" : "#000000"}
        background={dark ? "rgba(0,0,0,0.88)" : "rgba(255,255,255,0.88)"}
        rule={dark ? "#262626" : "#e5e5e5"}
        progress={dark ? "#ffffff" : "#000000"}
        fontFamily="var(--font-sans)"
        monoFamily="var(--font-mono)"
      />
    </div>
  );
}

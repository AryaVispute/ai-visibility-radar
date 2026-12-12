import type { ReactNode } from "react";

/** Shared tooltip shell for Recharts custom content. */
export function ChartTooltipBox({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground">
      <p className="mb-1 font-medium">{title}</p>
      <div className="num space-y-0.5 text-muted-foreground">{children}</div>
    </div>
  );
}

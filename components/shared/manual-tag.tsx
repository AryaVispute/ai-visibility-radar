import { Hand } from "lucide-react";
import { MANUAL_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Marks answers pasted from consumer apps, so they're never mixed up with API data. */
export function ManualTag({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border border-dashed border-foreground/60 px-1.5 py-0.5 text-xs", className)}>
      <Hand aria-hidden className="size-3" strokeWidth={1.75} />
      {MANUAL_LABEL}
    </span>
  );
}

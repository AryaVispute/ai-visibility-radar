import { isDemoData } from "@/lib/config";
import { cn } from "@/lib/utils";

/** Marks figures generated from mock data. Renders nothing when DATA_SOURCE=supabase. Server component. */
export function DemoBadge({ className }: { className?: string }) {
  if (!isDemoData()) return null;
  return (
    <span
      title="Generated sample data. No real AI models were queried."
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1.5 rounded-sm border border-dashed border-foreground/40 px-1.5 text-[11px] font-medium text-muted-foreground",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full border border-current" />
      Demo data
    </span>
  );
}

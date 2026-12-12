import type { RunStatus } from "@/lib/types";
import { capitalize } from "@/lib/format";
import { cn } from "@/lib/utils";

const MARK: Record<RunStatus, string> = {
  completed: "bg-foreground",
  running: "border border-foreground",
  queued: "border border-dashed border-muted-foreground",
  failed: "bg-foreground [clip-path:polygon(50%_0,100%_100%,0_100%)] rounded-none",
};

export function StatusLabel({ status }: { status: RunStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <span aria-hidden className={cn("size-2 rounded-full", MARK[status])} />
      {capitalize(status)}
    </span>
  );
}

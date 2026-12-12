import { CircleCheck, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";

/** Verified = confirmed by a second extraction pass. Shape and label, never color. */
export function VerifiedBadge({ verified, className }: { verified: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-xs",
        verified ? "border border-foreground font-medium" : "border border-dashed border-muted-foreground text-muted-foreground",
        className,
      )}
    >
      {verified ? <CircleCheck aria-hidden className="size-3" /> : <CircleDashed aria-hidden className="size-3" />}
      {verified ? "Verified" : "Unverified"}
    </span>
  );
}

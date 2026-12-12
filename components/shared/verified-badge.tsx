import { CircleCheck, CircleDashed } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Verified = the brand was found by rule matching and the free model's
 * classification passed verification. Unverified = the default type was kept.
 * Shape and label, never color.
 */
export function VerifiedBadge({ verified, className }: { verified: boolean; className?: string }) {
  return (
    <span
      title={verified ? "Found by rule matching; classification checked" : "Found by rule matching; classification not confirmed, shown as named only"}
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

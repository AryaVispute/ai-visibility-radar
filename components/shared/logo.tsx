import Link from "next/link";
import { cn } from "@/lib/utils";

/** Concentric rings with a single blip: the radar. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-5", className)} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="10.25" />
      <circle cx="12" cy="12" r="6.25" />
      <path d="M12 12 L19.5 5.5" />
      <circle cx="16.5" cy="9" r="1.75" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2 rounded-sm font-semibold tracking-tight", className)}>
      <LogoMark />
      <span>AI Visibility Radar</span>
    </Link>
  );
}

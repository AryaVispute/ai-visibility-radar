import Link from "next/link";
import { cn } from "@/lib/utils";

/** URL-param filter link for Radar Actions tables. Keeps the other params; scrolls to `anchor`. */
export function chipHref(base: string, params: URLSearchParams, key: string, value: string | null, anchor: string) {
  const next = new URLSearchParams(params);
  if (value) next.set(key, value);
  else next.delete(key);
  const qs = next.toString();
  return `${base}${qs ? `?${qs}` : ""}#${anchor}`;
}

export function FilterChip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn("rounded-full border px-3 py-1 text-xs transition-colors", active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-hover hover:text-foreground")}
    >
      {children}
    </Link>
  );
}

export function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

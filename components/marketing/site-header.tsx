import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { Button } from "@/components/ui/button";

export const SITE_HEADER_HEIGHT = 64;

/** Top bar for the public pages (landing and report). */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b bg-background print:hidden" style={{ height: SITE_HEADER_HEIGHT }}>
      <div className="flex h-full items-center justify-between gap-4 px-5 md:px-10">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/#how-it-works" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground md:inline-block">
            How it works
          </Link>
          <Link href="/report" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground sm:inline-block">
            Report
          </Link>
          <Link href="/actions" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground sm:inline-block">
            Actions
          </Link>
          <Link href="/build-log" className="hidden rounded-md px-3 py-2 text-sm text-muted-foreground hover:text-foreground lg:inline-block">
            Build log
          </Link>
          <ThemeToggle />
          <Button asChild size="sm" className="ml-1">
            <Link href="/dashboard">Dashboard</Link>
          </Button>
        </nav>
      </div>
    </header>
  );
}

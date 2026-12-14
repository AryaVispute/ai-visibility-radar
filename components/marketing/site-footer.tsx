import Link from "next/link";
import { LogoMark } from "@/components/shared/logo";
import { isDemoData } from "@/lib/config";
import { REPO_URL } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="flex flex-col gap-2 px-5 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between md:px-10">
        <span className="inline-flex items-center gap-2">
          <LogoMark className="size-4" /> AI Visibility Radar, a growth tool for AeroLeads
        </span>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-1">
          <Link href="/report" className="hover:text-foreground">Report</Link>
          <Link href="/actions" className="hover:text-foreground">Actions</Link>
          <Link href="/build-log" className="hover:text-foreground">Build log</Link>
          <a href={REPO_URL} className="hover:text-foreground">GitHub</a>
        </nav>
        {isDemoData() ? <span>All figures on this site are demo data until live runs begin.</span> : null}
      </div>
    </footer>
  );
}

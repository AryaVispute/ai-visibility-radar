import { LogoMark } from "@/components/shared/logo";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="flex flex-col gap-2 px-5 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between md:px-10">
        <span className="inline-flex items-center gap-2">
          <LogoMark className="size-4" /> AI Visibility Radar, a growth tool for AeroLeads
        </span>
        <span>All figures on this site are demo data until live runs begin.</span>
      </div>
    </footer>
  );
}

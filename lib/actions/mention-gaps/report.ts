/** Numbers and views for the Mention Gap Finder page and CSV. Pure. */
import { BRANDS, OWN_BRAND, type Brand } from "../../types";
import { csvCell } from "../index-audit/issues";
import type { GapPage, GapPrivate, PageType } from "./types";

export interface GapReport {
  fetched: number;
  readable: number;
  /** Readable pages naming at least one tracked competitor. */
  withCompetitors: number;
  /** …of those, pages without AeroLeads. */
  missing: number;
  /** Readable pages that mention AeroLeads. */
  withAeroLeads: number;
  /** Pages missing AeroLeads, split by who runs the site. */
  missingIndependent: number;
  missingVendor: number;
  skipped: { status: GapPage["fetchStatus"]; count: number }[];
  /** Readable pages naming each brand, most first (AeroLeads included). */
  brandCounts: { brand: Brand; pages: number }[];
  opportunities: GapPage[];
}

export function buildGapReport(pages: GapPage[]): GapReport {
  const readable = pages.filter((p) => p.fetchStatus === "ok");
  const withCompetitors = readable.filter((p) => p.competitors.length > 0);
  const statuses = new Map<GapPage["fetchStatus"], number>();
  for (const p of pages) if (p.fetchStatus !== "ok") statuses.set(p.fetchStatus, (statuses.get(p.fetchStatus) ?? 0) + 1);
  return {
    fetched: pages.length,
    readable: readable.length,
    withCompetitors: withCompetitors.length,
    missing: withCompetitors.filter((p) => !p.aeroleadsPresent).length,
    withAeroLeads: readable.filter((p) => p.aeroleadsPresent).length,
    missingIndependent: withCompetitors.filter((p) => !p.aeroleadsPresent && !p.vendorBlog).length,
    missingVendor: withCompetitors.filter((p) => !p.aeroleadsPresent && p.vendorBlog).length,
    skipped: [...statuses].map(([status, count]) => ({ status, count })).sort((a, b) => b.count - a.count),
    brandCounts: BRANDS.map((brand) => ({ brand, pages: readable.filter((p) => (brand === OWN_BRAND ? p.aeroleadsPresent : p.competitors.includes(brand))).length })).sort(
      (a, b) => b.pages - a.pages || a.brand.localeCompare(b.brand),
    ),
    opportunities: pages.filter((p) => p.rank !== null).sort((a, b) => a.rank! - b.rank!),
  };
}

export interface GapFilter {
  type: PageType | null;
  competitor: Brand | null;
  site: "independent" | "vendor" | null;
}

export function filterOpportunities(list: GapPage[], f: GapFilter): GapPage[] {
  return list.filter(
    (p) => (!f.type || p.pageType === f.type) && (!f.competitor || p.competitors.includes(f.competitor)) && (!f.site || (f.site === "vendor") === p.vendorBlog),
  );
}

export const FETCH_STATUS_LABEL: Record<GapPage["fetchStatus"], string> = {
  pending: "Not fetched yet",
  ok: "Read",
  blocked_robots: "Blocked by robots.txt",
  challenged: "Bot check, skipped",
  http_error: "Error status",
  error: "Failed to load",
  not_html: "Not a web page",
};

export function gapsCsv(pages: GapPage[], privates: GapPrivate[] | null): string {
  const priv = new Map((privates ?? []).map((p) => [p.url, p]));
  const cols: [string, (p: GapPage) => string | number | boolean | null][] = [
    ["rank", (p) => p.rank],
    ["score", (p) => p.score],
    ["url", (p) => p.url],
    ["host", (p) => p.host],
    ["title", (p) => p.title ?? p.searchTitle],
    ["page_type", (p) => p.pageType],
    ["best_position", (p) => p.bestPosition],
    ["keywords", (p) => p.keywords.join(" | ")],
    ["fetch_status", (p) => p.fetchStatus],
    ["competitors", (p) => p.competitors.join(" ")],
    ["aeroleads_present", (p) => p.aeroleadsPresent],
    ["vendor_blog", (p) => p.vendorBlog],
    ["vendor_reason", (p) => p.vendorReason ?? null],
  ];
  if (privates) {
    cols.push(
      ["author", (p) => priv.get(p.url)?.author ?? null],
      ["contact_url", (p) => priv.get(p.url)?.contactUrl ?? null],
      ["write_for_us_url", (p) => priv.get(p.url)?.writeForUsUrl ?? null],
      ["pitch_status", (p) => priv.get(p.url)?.pitchStatus ?? null],
      ["pitch_subject", (p) => priv.get(p.url)?.pitchSubject ?? null],
      ["pitch_body", (p) => priv.get(p.url)?.pitchBody ?? null],
    );
  }
  const rows = [...pages].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.bestPosition - b.bestPosition);
  return `${[cols.map(([h]) => h).join(","), ...rows.map((p) => cols.map(([, f]) => csvCell(f(p))).join(","))].join("\r\n")}\r\n`;
}

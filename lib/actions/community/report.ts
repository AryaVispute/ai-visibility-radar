/** Numbers and views for the Community Radar page and CSV. Pure. */
import { BRANDS, OWN_BRAND, type Brand } from "../../types";
import { csvCell } from "../index-audit/issues";
import type { Intent, Platform, Thread, ThreadDraft } from "./types";

export const INTENT_LABEL: Record<Intent, string> = {
  recommendation: "Asking for a recommendation",
  comparison: "Comparing tools",
  complaint: "Complaining about a tool",
  other: "Other",
};

export interface CommunityReport {
  threads: number;
  byPlatform: Record<Platform, number>;
  byIntent: Record<Intent, number>;
  /** Threads asking for a recommendation or comparing tools. */
  buying: number;
  /** Threads naming each competitor, most first. */
  competitorCounts: { brand: Brand; threads: number }[];
  aeroleadsNamed: number;
  top: Thread[];
}

export function buildCommunityReport(threads: Thread[]): CommunityReport {
  const count = <K extends string>(keys: readonly K[], f: (t: Thread) => K) => Object.fromEntries(keys.map((k) => [k, threads.filter((t) => f(t) === k).length])) as Record<K, number>;
  const byIntent = count(["recommendation", "comparison", "complaint", "other"] as const, (t) => t.intent);
  return {
    threads: threads.length,
    byPlatform: count(["reddit", "quora"] as const, (t) => t.platform),
    byIntent,
    buying: byIntent.recommendation + byIntent.comparison,
    competitorCounts: BRANDS.filter((b) => b !== OWN_BRAND)
      .map((brand) => ({ brand, threads: threads.filter((t) => t.competitors.includes(brand)).length }))
      .sort((a, b) => b.threads - a.threads || a.brand.localeCompare(b.brand)),
    aeroleadsNamed: threads.filter((t) => t.aeroleadsNamed).length,
    top: threads.filter((t) => t.rank !== null).sort((a, b) => a.rank! - b.rank!),
  };
}

export interface ThreadFilter {
  platform: Platform | null;
  intent: Intent | null;
  competitor: Brand | null;
}

export function filterThreads(list: Thread[], f: ThreadFilter): Thread[] {
  return list.filter((t) => (!f.platform || t.platform === f.platform) && (!f.intent || t.intent === f.intent) && (!f.competitor || t.competitors.includes(f.competitor)));
}

/** All threads; reply drafts only when passed (admins). */
export function communityCsv(threads: Thread[], drafts: ThreadDraft[] | null): string {
  const byUrl = new Map((drafts ?? []).map((d) => [d.url, d]));
  const cols: [string, (t: Thread) => string | number | boolean | null][] = [
    ["rank", (t) => t.rank],
    ["score", (t) => t.score],
    ["platform", (t) => t.platform],
    ["community", (t) => t.community],
    ["title", (t) => t.title],
    ["url", (t) => t.url],
    ["date", (t) => t.postedAt ?? t.dateText],
    ["comments", (t) => t.comments],
    ["intent", (t) => t.intent],
    ["competitors", (t) => t.competitors.join(" ")],
    ["aeroleads_named", (t) => t.aeroleadsNamed],
    ["best_position", (t) => t.bestPosition],
    ["queries", (t) => t.queries.join(" | ")],
    ["snippet", (t) => t.snippet],
  ];
  if (drafts) {
    cols.push(
      ["draft_status", (t) => byUrl.get(t.url)?.status ?? null],
      ["draft_mentions_aeroleads", (t) => byUrl.get(t.url)?.mentionsAeroLeads ?? null],
      ["draft_reply", (t) => byUrl.get(t.url)?.reply ?? null],
    );
  }
  const rows = [...threads].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.score - a.score);
  return `${[cols.map(([h]) => h).join(","), ...rows.map((t) => cols.map(([, f]) => csvCell(f(t))).join(","))].join("\r\n")}\r\n`;
}

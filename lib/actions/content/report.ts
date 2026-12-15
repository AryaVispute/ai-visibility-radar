/** Content Engine headline numbers and CSV. Pure. */
import { csvCell } from "../index-audit/issues";
import { SOURCE_LABEL } from "./topics";
import { SIGNAL_SOURCES, type ContentDraft, type ContentResult, type SignalSource, type Topic } from "./types";

export interface ContentReport {
  signals: number;
  seen: number;
  bySource: Record<SignalSource, number>;
  topics: number;
  top: Topic[];
  aeroleadsNamed: number;
}

export function buildContentReport({ meta, signals, topics }: ContentResult): ContentReport {
  const bySource = Object.fromEntries(SIGNAL_SOURCES.map((s) => [s, signals.filter((x) => x.source === s).length])) as Record<SignalSource, number>;
  return {
    signals: signals.length,
    seen: meta.signalsSeen,
    bySource,
    topics: topics.length,
    top: topics.filter((t) => t.rank !== null).sort((a, b) => a.rank! - b.rank!),
    aeroleadsNamed: signals.filter((s) => s.aeroleads).length,
  };
}

/** Topics as CSV; admins also get each topic's passing drafts count and best quality. */
export function topicsCsv(topics: Topic[], drafts: ContentDraft[] | null): string {
  const cols: [string, (t: Topic) => string | number | boolean | null][] = [
    ["rank", (t) => t.rank],
    ["topic", (t) => t.label],
    ["kind", (t) => t.kind],
    ["signals", (t) => t.signalCount],
    ["sources", (t) => t.sources.map((s) => SOURCE_LABEL[s]).join("; ")],
    ["competitors", (t) => t.competitors.join("; ")],
    ["aeroleads_missing", (t) => t.aeroleadsMissing],
    ["score_sources", (t) => t.parts.sources],
    ["score_volume", (t) => t.parts.volume],
    ["score_recency", (t) => t.parts.recency],
    ["score_competitors", (t) => t.parts.competitors],
    ["score_aeroleads_missing", (t) => t.parts.aeroleadsMissing],
    ["base", (t) => t.base],
    ["weight", (t) => t.weight],
    ["score", (t) => t.score],
    ["examples", (t) => t.examples.join(" | ")],
  ];
  if (drafts) {
    cols.push(["drafts_passed", (t) => drafts.filter((d) => d.topicKey === t.key && d.status === "ok").length]);
    cols.push(["best_quality", (t) => Math.max(0, ...drafts.filter((d) => d.topicKey === t.key && d.quality !== null).map((d) => d.quality!)) || ""]);
  }
  return `${[cols.map(([h]) => h).join(","), ...topics.map((t) => cols.map(([, f]) => csvCell(f(t))).join(","))].join("\r\n")}\r\n`;
}

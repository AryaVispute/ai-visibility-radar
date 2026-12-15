/**
 * Content Engine learning loop. Pure. Published drafts with results feed the
 * next run: a topic kind or format whose pieces convert better than average gets
 * a higher weight. The weight is shrunk toward 1 while results are few, and kept
 * between 0.5 and 2, so one lucky post can't take over the ranking.
 *
 *   rate   = (clicks + 5 × signups) / views        (a signup is worth 5 clicks)
 *   weight = 1 + n / (n + 3) × (groupRate / overallRate − 1),  clamped to [0.5, 2]
 */
import { DRAFT_FORMATS, TOPIC_KINDS, type ContentDraft, type DraftFormat, type TopicKind, type Weight, type Weights } from "./types";

export const SIGNUP_VALUE = 5;
/** Results needed before a group's own rate counts as much as the prior (weight 1). */
export const SHRINK = 3;
export const MIN_WEIGHT = 0.5;
export const MAX_WEIGHT = 2;

export interface ResultRow {
  kind: TopicKind;
  format: DraftFormat;
  views: number;
  clicks: number;
  signups: number;
}

const value = (r: Pick<ResultRow, "clicks" | "signups">) => r.clicks + SIGNUP_VALUE * r.signups;
const rateOf = (rows: ResultRow[]) => {
  const views = rows.reduce((n, r) => n + r.views, 0);
  return views > 0 ? rows.reduce((n, r) => n + value(r), 0) / views : null;
};
const round = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/** Published drafts that have results (views > 0), with their topic kind. */
export function resultRows(drafts: (Pick<ContentDraft, "format" | "review" | "views" | "clicks" | "signups"> & { kind: TopicKind })[]): ResultRow[] {
  return drafts
    .filter((d) => d.review === "published" && (d.views ?? 0) > 0)
    .map((d) => ({ kind: d.kind, format: d.format, views: d.views!, clicks: d.clicks ?? 0, signups: d.signups ?? 0 }));
}

function weightFor(key: string, rows: ResultRow[], overall: number | null): Weight {
  const n = rows.length;
  const rate = rateOf(rows);
  if (!n || rate === null) return { key, weight: 1, n: 0, rate: null, overall, reason: "No published results yet: neutral weight 1." };
  if (!overall) return { key, weight: 1, n, rate, overall, reason: "No clicks or signups recorded yet across all content: neutral weight 1." };
  const raw = 1 + (n / (n + SHRINK)) * (rate / overall - 1);
  const weight = round(Math.min(MAX_WEIGHT, Math.max(MIN_WEIGHT, raw)));
  const vs = rate / overall;
  const reason =
    Math.abs(weight - 1) < 0.01
      ? `Converts at the average rate (${n} result${n === 1 ? "" : "s"}).`
      : `Converts at ${round(vs, 1)}× the average over ${n} result${n === 1 ? "" : "s"}${n < SHRINK ? ", shrunk toward 1 because results are few" : ""}${raw !== weight ? `, capped at ${weight}` : ""}.`;
  return { key, weight, n, rate: round(rate, 4), overall: round(overall, 4), reason };
}

export function learnWeights(rows: ResultRow[]): Weights {
  const overall = rateOf(rows);
  return {
    kinds: TOPIC_KINDS.map((k) => weightFor(k, rows.filter((r) => r.kind === k), overall)),
    formats: DRAFT_FORMATS.map((f) => weightFor(f, rows.filter((r) => r.format === f), overall)),
    results: rows.length,
  };
}

export const neutralWeights = (): Weights => learnWeights([]);

export const formatWeight = (weights: Weights | null, format: DraftFormat) => weights?.formats.find((w) => w.key === format)?.weight ?? 1;

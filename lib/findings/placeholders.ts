/**
 * Every placeholder findings.md (and the README results) may use, with how its
 * value is computed from live metrics. Numbers are never typed into the text:
 * {{sov.AeroLeads}} is filled at render time. `npm run findings:check` rejects
 * unknown placeholders and raw numbers. Pure: data comes in, strings go out.
 */
import type { DashboardStats, GapItem, Insights, ShareOfVoiceRow, SourceComparison } from "../data/types";
import { formatDate, modelName, pct } from "../format";
import type { ReviewStats } from "../review";
import { BRANDS, OWN_BRAND, type Brand } from "../types";

export interface FindingsData {
  stats: DashboardStats;
  sov: ShareOfVoiceRow[];
  gaps: GapItem[];
  insights: Insights;
  review: ReviewStats | null;
  comparison: SourceComparison | null;
  /** Active API model names in the run, in order. */
  models: string[];
}

interface Placeholder {
  description: string;
  value: (d: FindingsData) => string;
}

const DASH = "—";
const share = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? DASH : pct(v, digits));

/** Placeholder-safe brand keys: {{sov.Snovio}} for Snov.io. */
export const BRAND_KEYS: Record<Brand, string> = {
  AeroLeads: "AeroLeads", Apollo: "Apollo", Hunter: "Hunter", Lusha: "Lusha", "Snov.io": "Snovio", RocketReach: "RocketReach", Kaspr: "Kaspr", ZoomInfo: "ZoomInfo",
};

function gapPlaceholders(rank: number): Record<string, Placeholder> {
  const gap = (d: FindingsData) => d.gaps[rank - 1];
  return {
    [`gaps.top${rank}.prompt`]: { description: `Prompt text of gap #${rank}`, value: (d) => (gap(d) ? `“${gap(d)!.prompt.text}”` : DASH) },
    [`gaps.top${rank}.missing`]: { description: `Answers missing AeroLeads in gap #${rank}, as "x of y"`, value: (d) => (gap(d) ? `${gap(d)!.gapResponses.length} of ${gap(d)!.totalResponses}` : DASH) },
    [`gaps.top${rank}.winners`]: { description: `Top competitors recommended in gap #${rank}`, value: (d) => (gap(d) ? gap(d)!.competitors.slice(0, 3).map((c) => c.brand).join(", ") : DASH) },
  };
}

/** "5–6%" from the lowest to highest rate, or "6%" when they round the same. */
export function rateRange(rates: number[]): string {
  if (rates.length === 0) return DASH;
  const lo = pct(Math.min(...rates), 0);
  const hi = pct(Math.max(...rates), 0);
  return lo === hi ? lo : `${lo.replace("%", "")}–${hi}`;
}

function modelHitsEach(d: FindingsData): string {
  const hits = d.stats.modelRates.map((m) => m.hits);
  if (hits.length === 0) return DASH;
  const lo = Math.min(...hits);
  const hi = Math.max(...hits);
  return `${lo === hi ? lo : `${lo}–${hi}`} answer${hi === 1 ? "" : "s"} each`;
}

const rows = (d: FindingsData) => new Map(d.sov.map((r) => [r.brand, r]));

export const PLACEHOLDERS: Record<string, Placeholder> = {
  "run.date": { description: "Date of the run", value: (d) => formatDate(d.stats.run.startedAt) },
  "run.models": { description: "Number of models in the run", value: (d) => String(d.stats.modelCount) },
  "run.modelNames": { description: "API model names", value: (d) => d.models.join(", ") || DASH },
  "n.responses": { description: "Analyzed answers", value: (d) => String(d.stats.responseCount) },
  "n.prompts": { description: "Prompts asked", value: (d) => String(d.stats.promptsTotal) },
  "n.recommendations": { description: "Recommendations of tracked brands (share-of-voice denominator)", value: (d) => String(d.stats.ownShare.n) },
  "n.manual": { description: "Manual answers from free web apps", value: (d) => String(d.stats.manualCount) },
  "n.truncated": { description: "Answers that stopped at the output cap", value: (d) => String(d.stats.truncatedCount) },
  ...Object.fromEntries(
    BRANDS.map((b) => [`sov.${BRAND_KEYS[b]}`, { description: `${b}'s share of voice`, value: (d: FindingsData) => share(rows(d).get(b)?.n ? rows(d).get(b)!.share : null) }]),
  ),
  "sov.leader": { description: "Brand with the highest share of voice", value: (d) => d.sov[0]?.brand ?? DASH },
  "sov.leaderShare": { description: "The leader's share of voice", value: (d) => share(d.sov[0]?.n ? d.sov[0].share : null) },
  "rank.AeroLeads": { description: "AeroLeads' rank by share of voice, as \"x of y\"", value: (d) => `${d.sov.findIndex((r) => r.brand === OWN_BRAND) + 1} of ${d.sov.length}` },
  "rate.recommend.AeroLeads": { description: "Share of answers that recommend AeroLeads", value: (d) => share(d.stats.recommendRate.value, 0) },
  "position.AeroLeads": { description: "AeroLeads' average position when recommended", value: (d) => (d.stats.avgPosition.value === null ? DASH : `#${d.stats.avgPosition.value.toFixed(1)}`) },
  "position.n": { description: "Times AeroLeads was recommended", value: (d) => String(d.stats.avgPosition.n) },
  "prompts.withAeroLeads": { description: "Prompts where AeroLeads appears, as \"x of y\"", value: (d) => `${d.stats.promptsAppearing} of ${d.stats.promptsTotal}` },
  "model.best": { description: "Model that mentions AeroLeads most", value: (d) => (d.stats.bestModel ? modelName(d.stats.bestModel.model) : DASH) },
  "model.best.rate": { description: "The best model's AeroLeads mention rate", value: (d) => share(d.stats.bestModel?.rate, 0) },
  "model.worst": { description: "Model that mentions AeroLeads least", value: (d) => (d.stats.worstModel ? modelName(d.stats.worstModel.model) : DASH) },
  "model.count": { description: "Models compared by AeroLeads mention rate", value: (d) => String(d.stats.modelRates.length) },
  "model.rateRange": { description: "Lowest to highest AeroLeads mention rate across models", value: (d) => rateRange(d.stats.modelRates.map((m) => m.rate)) },
  "model.hitsEach": { description: "Answers per model naming AeroLeads, e.g. \"1 answer each\"", value: (d) => modelHitsEach(d) },
  "prompts.withAeroLeadsNamed": { description: "How many prompts with AeroLeads already name it in the question: \"every one\" or \"x of y\"", value: (d) => (d.stats.promptsAppearing > 0 && d.stats.promptsAppearingNamed === d.stats.promptsAppearing ? "every one" : `${d.stats.promptsAppearingNamed} of ${d.stats.promptsAppearing}`) },
  "model.worst.rate": { description: "The worst model's AeroLeads mention rate", value: (d) => share(d.stats.worstModel?.rate, 0) },
  "gaps.count": { description: "Prompts with a gap", value: (d) => String(d.gaps.length) },
  ...gapPlaceholders(1),
  ...gapPlaceholders(2),
  ...gapPlaceholders(3),
  "discovered.count": { description: "Untracked tools recommended", value: (d) => String(d.insights.discovered.length) },
  "discovered.top": { description: "Most-recommended untracked tool", value: (d) => d.insights.discovered[0]?.name ?? DASH },
  "discovered.topCount": { description: "Answers naming the top untracked tool", value: (d) => String(d.insights.discovered[0]?.inScope ?? 0) },
  "discovered.list": { description: "Top five untracked tools", value: (d) => d.insights.discovered.slice(0, 5).map((x) => x.name).join(", ") || DASH },
  "accuracy.precision": { description: "Hand-checked extraction precision", value: (d) => share(d.review?.precision.value, 0) },
  "accuracy.recall": { description: "Hand-checked extraction recall", value: (d) => share(d.review?.recall.value, 0) },
  "accuracy.classification": { description: "Real mentions given the right type", value: (d) => share(d.review?.classification.value, 0) },
  "accuracy.n": { description: "Answers checked by hand", value: (d) => String(d.review?.answers ?? 0) },
  "api.recommendRate": { description: "API answers recommending AeroLeads (shared prompts)", value: (d) => share(d.comparison?.rows.find((r) => r.source === "api")?.ownRecommendRate, 0) },
  "manual.recommendRate": { description: "Manual answers recommending AeroLeads (shared prompts)", value: (d) => share(d.comparison?.rows.find((r) => r.source === "manual")?.answers ? d.comparison!.rows.find((r) => r.source === "manual")!.ownRecommendRate : null, 0) },
  "comparison.sharedPrompts": { description: "Prompts answered by both API models and manual samples", value: (d) => String(d.comparison?.sharedPrompts ?? 0) },
};

export const PLACEHOLDER_PATTERN = /\{\{\s*([A-Za-z0-9_.]+)\s*\}\}/g;

export function isPlaceholder(key: string): boolean {
  return Object.hasOwn(PLACEHOLDERS, key);
}

/** Fills every {{key}}; unknown keys are left visible as [unknown: key]. */
export function fillPlaceholders(text: string, data: FindingsData): string {
  return text.replace(PLACEHOLDER_PATTERN, (_, key: string) => (isPlaceholder(key) ? PLACEHOLDERS[key].value(data) : `[unknown: ${key}]`));
}

export interface FindingsProblem {
  line: number;
  message: string;
}

/**
 * Problems `findings:check` reports: unknown placeholders, and any digit outside
 * a placeholder (ordered-list markers like "1." at the start of a line are allowed).
 */
export function checkFindings(markdown: string): FindingsProblem[] {
  const problems: FindingsProblem[] = [];
  const body = markdown.replace(/^---\n[\s\S]*?\n---\n/, (m) => "\n".repeat(m.split("\n").length - 1));
  body.split("\n").forEach((raw, i) => {
    const line = i + 1;
    for (const m of raw.matchAll(PLACEHOLDER_PATTERN)) {
      if (!isPlaceholder(m[1])) problems.push({ line, message: `unknown placeholder {{${m[1]}}}` });
    }
    const stripped = raw.replace(PLACEHOLDER_PATTERN, "").replace(/^\s*\d+\.\s/, "").replace(/\]\([^)]*\)/g, "]");
    const number = stripped.match(/\d[\d,.]*\s*%?|%/);
    if (number) problems.push({ line, message: `raw number "${number[0].trim()}"; use a placeholder instead` });
  });
  return problems;
}

/** Splits findings.md into its sections by "## " heading (front matter removed). */
export function findingsSections(markdown: string): { draft: boolean; sections: Map<string, string> } {
  const front = markdown.match(/^---\n([\s\S]*?)\n---\n/);
  const draft = /status:\s*draft/i.test(front?.[1] ?? "");
  const body = front ? markdown.slice(front[0].length) : markdown;
  const sections = new Map<string, string>();
  for (const part of body.split(/^## /m).slice(1)) {
    const nl = part.indexOf("\n");
    sections.set(part.slice(0, nl).trim().toLowerCase(), part.slice(nl + 1).trim());
  }
  return { draft, sections };
}

/**
 * Builds every page's data from a raw snapshot. Shared by the mock and Supabase
 * sources so view logic exists once; all metrics come from lib/metrics.ts.
 */
import { buildInsightDrafts, draftsAsInsights } from "../insights-rules";
import {
  averagePosition,
  brandModelMatrix,
  citedUrlStats,
  compareSources,
  domainOf,
  gapList,
  indexMentions,
  isRecommended,
  mentionRate,
  ownShareOfVoice,
  promptsWithBrand,
  rateByModel,
  recommendRate,
  shareOfVoice,
  type GapItem,
  type ShareOfVoiceRow,
  type SourceComparison,
} from "../metrics";
import { reviewSample, reviewStats } from "../review";
import { isOutreachKind, type SourceMeta } from "../sources";
import { BRAND_DEFS } from "../brands";
import { OWN_BRAND } from "../types";
import type { DataFilter, DiscoveredBrand, Insight, Mention, Model, Prompt, Response, Review, Run } from "../types";
import type {
  BrandModelMatrix,
  DashboardStats,
  DomainStat,
  FilterOptions,
  Insights,
  Recommendation,
  ReviewData,
  RunDetail,
  RunSummary,
  TrendPoint,
} from "./types";
import type { ReviewStats } from "../review";

/** Raw records a source has loaded. */
export interface Snapshot {
  prompts: Prompt[];
  models: Model[];
  runs: Run[];
  responses: Response[];
  mentions: Mention[];
  discovered: DiscoveredBrand[];
  /** Stored insights (Supabase); empty in mock mode, which computes them. */
  insights: Insight[];
  reviews: Review[];
  /** How to describe a cited URL (curated catalog in mock, heuristic in Supabase). */
  sourceMeta: (url: string) => SourceMeta;
}

/** Snapshot plus lookups computed once per load. */
export interface IndexedSnapshot extends Snapshot {
  byResponse: Map<string, Mention[]>;
  /** All runs, oldest first. */
  sortedRuns: Run[];
  /**
   * Runs that feed metrics, oldest first: not dry runs, with analyzed answers.
   * A run whose answers aren't analyzed yet would otherwise show zeros that
   * look like real data.
   */
  metricRuns: Run[];
}

export function indexSnapshot(s: Snapshot): IndexedSnapshot {
  const byResponse = indexMentions(s.mentions);
  const analyzed = new Set(s.responses.filter((r) => r.analysisStatus === "done").map((r) => r.runId));
  const sortedRuns = [...s.runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return { ...s, byResponse, sortedRuns, metricRuns: sortedRuns.filter((r) => !r.isDryRun && analyzed.has(r.id)) };
}

/* ------------------------------------------------------------------ */
/* Scoping                                                             */
/* ------------------------------------------------------------------ */

/**
 * The requested run, else the latest completed non-pilot run, else the latest
 * non-pilot run. Pilot runs are only the default when nothing else exists, and
 * pages then say so.
 */
function resolveRun(s: IndexedSnapshot, runId?: string): Run | null {
  const runs = s.metricRuns;
  if (runs.length === 0) return null;
  const requested = runs.find((r) => r.id === runId);
  if (requested) return requested;
  const official = [...runs].reverse().filter((r) => !r.isPilot);
  return official.find((r) => r.status === "completed") ?? official[0] ?? runs[runs.length - 1];
}

/** Runs that feed trends and run-over-run deltas: non-pilot, unless only pilots exist. */
function trendRuns(s: IndexedSnapshot): Run[] {
  const official = s.metricRuns.filter((r) => !r.isPilot);
  return official.length > 0 ? official : s.metricRuns;
}

function resolveModel(s: IndexedSnapshot, modelId?: string): Model | undefined {
  return s.models.find((m) => m.id === modelId);
}

/**
 * Answers that count toward metrics: analyzed answers with text (errors, skips
 * and answers still waiting for analysis are left out). Manual samples are
 * left out unless asked for: they never feed headline numbers by default.
 */
function responsesFor(s: IndexedSnapshot, runId: string, modelId?: string, includeManual = false): Response[] {
  return s.responses.filter(
    (r) => r.runId === runId && r.status === "ok" && r.analysisStatus === "done" && (includeManual || r.source !== "manual") && (!modelId || r.modelId === modelId),
  );
}

function includeManualOf(filter: DataFilter): boolean {
  // Headline numbers are API answers only; manual samples are opt-in.
  return filter.includeManual === true;
}

/** Responses for a filter, with the model filter and manual toggle applied. */
function scoped(s: IndexedSnapshot, run: Run, filter: DataFilter): Response[] {
  return responsesFor(s, run.id, resolveModel(s, filter.modelId)?.id, includeManualOf(filter));
}

function mentionsFor(s: IndexedSnapshot, responses: Response[]): Mention[] {
  return responses.flatMap((r) => s.byResponse.get(r.id) ?? []);
}

function ownShareOf(mentions: Mention[]): number | null {
  return ownShareOfVoice(mentions).value;
}

/** Models that answered in this run, in configured order. */
function modelsInRun(s: IndexedSnapshot, runId: string): Model[] {
  const ids = new Set(s.responses.filter((r) => r.runId === runId).map((r) => r.modelId));
  return s.models.filter((m) => ids.has(m.id));
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

export function buildFilterOptions(s: IndexedSnapshot, filter: DataFilter): FilterOptions | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return {
    runs: [...s.metricRuns].reverse(),
    models: modelsInRun(s, run.id).filter((m) => includeManualOf(filter) || m.provider !== "manual"),
    selectedRunId: run.id,
    selectedModelId: resolveModel(s, filter.modelId)?.id ?? null,
    defaultRunId: resolveRun(s)?.id ?? run.id,
    includeManual: includeManualOf(filter),
    hasManual: s.responses.some((r) => r.runId === run.id && r.source === "manual" && r.status === "ok"),
  };
}

const OWN_ALIASES = BRAND_DEFS.find((b) => b.name === OWN_BRAND)?.aliases ?? [OWN_BRAND];

/** True when a prompt's question itself names AeroLeads (e.g. "Compare ... and AeroLeads"). */
function namesOwnBrand(text: string): boolean {
  const lower = text.toLowerCase();
  return OWN_ALIASES.some((a) => lower.includes(a.toLowerCase()));
}

export function buildDashboardStats(s: IndexedSnapshot, filter: DataFilter): DashboardStats | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  const model = resolveModel(s, filter.modelId) ?? null;
  const includeManual = includeManualOf(filter);
  const responses = scoped(s, run, filter);
  const mentions = mentionsFor(s, responses);
  const ownShare = ownShareOfVoice(mentions);

  const series = trendRuns(s);
  const prevRun = series[series.findIndex((r) => r.id === run.id) - 1];
  const prevShare = prevRun ? ownShareOf(mentionsFor(s, responsesFor(s, prevRun.id, model?.id, includeManual))) : null;
  const ownShareDelta = ownShare.value !== null && prevShare !== null ? ownShare.value - prevShare : null;

  const runModels = modelsInRun(s, run.id).filter((m) => includeManual || m.provider !== "manual");
  const appearing = promptsWithBrand(responses, s.byResponse);
  const ranked = rateByModel(responsesFor(s, run.id, undefined, includeManual), s.byResponse, runModels);

  return {
    run,
    model,
    modelCount: runModels.length,
    responseCount: responses.length,
    ownShare,
    ownShareDelta,
    avgPosition: averagePosition(mentions),
    recommendRate: { value: responses.length ? recommendRate(responses, s.byResponse) : null, n: responses.length },
    truncatedCount: responses.filter((r) => r.truncated).length,
    // Manual answers in the run, whether or not this view includes them.
    manualCount: responsesFor(s, run.id, undefined, true).filter((r) => r.source === "manual").length,
    pendingAnalysis: s.responses.filter((r) => r.runId === run.id && r.status === "ok" && r.analysisStatus !== "done").length,
    includeManual,
    promptsAppearing: appearing.size,
    promptsAppearingNamed: [...appearing].filter((id) => namesOwnBrand(s.prompts.find((p) => p.id === id)?.text ?? "")).length,
    promptsTotal: new Set(responses.map((r) => r.promptId)).size,
    bestModel: ranked[0] ?? null,
    worstModel: ranked[ranked.length - 1] ?? null,
    modelRates: ranked,
  };
}

export function buildShareOfVoice(s: IndexedSnapshot, filter: DataFilter): ShareOfVoiceRow[] | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return shareOfVoice(mentionsFor(s, scoped(s, run, filter)));
}

export function buildSourceComparison(s: IndexedSnapshot, filter: DataFilter): SourceComparison | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return compareSources(responsesFor(s, run.id, undefined, true), s.byResponse);
}

export function buildBrandModelMatrix(s: IndexedSnapshot, filter: DataFilter): BrandModelMatrix | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  const model = resolveModel(s, filter.modelId);
  const models = model ? [model] : modelsInRun(s, run.id).filter((m) => includeManualOf(filter) || m.provider !== "manual");
  return { models, cells: brandModelMatrix(responsesFor(s, run.id, undefined, includeManualOf(filter)), s.byResponse, models) };
}

export function buildGapList(s: IndexedSnapshot, filter: DataFilter): GapItem[] | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return gapList(s.prompts, scoped(s, run, filter), s.byResponse);
}

export function buildTrend(s: IndexedSnapshot, filter: Pick<DataFilter, "modelId" | "includeManual">): TrendPoint[] {
  const modelId = resolveModel(s, filter.modelId)?.id;
  return trendRuns(s)
    .map((run) => ({ run, responses: responsesFor(s, run.id, modelId, includeManualOf(filter)) }))
    .filter(({ responses }) => responses.length > 0)
    .map(({ run, responses }) => ({
      runId: run.id,
      startedAt: run.startedAt,
      share: ownShareOf(mentionsFor(s, responses)) ?? 0,
      mentionRate: mentionRate(responses, s.byResponse),
    }));
}

export function buildRuns(s: IndexedSnapshot): RunSummary[] {
  const analyzed = new Set(s.metricRuns.map((r) => r.id));
  return s.sortedRuns
    .map((run, i) => {
      const all = s.responses.filter((r) => r.runId === run.id);
      const api = all.filter((r) => r.source === "api");
      const responses = responsesFor(s, run.id);
      const mentions = mentionsFor(s, responses);
      const isAnalyzed = analyzed.has(run.id) || (run.isDryRun && responses.length > 0);
      return {
        ...run,
        number: i + 1,
        responseCount: responses.length,
        okCount: api.filter((r) => r.status === "ok").length,
        errorCount: api.filter((r) => r.status === "error").length,
        skippedCount: api.filter((r) => r.status === "skipped").length,
        truncatedCount: api.filter((r) => r.truncated).length,
        manualCount: all.filter((r) => r.source === "manual").length,
        promptCount: new Set(responses.map((r) => r.promptId)).size,
        modelCount: new Set(responses.map((r) => r.modelId)).size,
        analyzed: isAnalyzed,
        ownShare: isAnalyzed ? ownShareOf(mentions) : null,
        verifiedRate: isAnalyzed && mentions.length ? mentions.filter((m) => m.verified).length / mentions.length : null,
        recommendedCount: mentions.filter(isRecommended).length,
        analysisDone: responses.length,
        analysisPending: all.filter((r) => r.status === "ok" && r.analysisStatus !== "done").length,
        insightCount: s.insights.filter((i) => i.runId === run.id).length,
      };
    })
    .reverse();
}

export function buildRunDetail(s: IndexedSnapshot, id: string): RunDetail | null {
  const run = buildRuns(s).find((r) => r.id === id);
  if (!run) return null;
  // Every outcome, including errors, skips and manual answers.
  const responses = s.responses.filter((r) => r.runId === id).map((r) => ({ ...r, mentions: s.byResponse.get(r.id) ?? [] }));
  const promptIds = new Set([...run.promptIds, ...responses.map((r) => r.promptId)]);
  const modelIds = new Set([...run.modelIds, ...responses.map((r) => r.modelId)]);
  return {
    run,
    prompts: s.prompts.filter((p) => promptIds.has(p.id)),
    // API models first, then manual ones, each in configured order.
    models: s.models.filter((m) => modelIds.has(m.id)).sort((a, b) => Number(a.provider === "manual") - Number(b.provider === "manual")),
    responses,
  };
}

function recommend(gap: GapItem, sources: SourceMeta[], runId: string, pitched: Set<string>): Recommendation {
  const top = gap.competitors[0]?.brand ?? "Apollo";
  // Suggest each outreach target once; later gaps fall through to content actions.
  const missingTarget = sources.find((src) => isOutreachKind(src.kind) && src.listsAeroLeads === false && !pitched.has(src.url));
  if (missingTarget) pitched.add(missingTarget.url);
  const base = {
    id: gap.prompt.id,
    prompt: gap.prompt,
    gapResponses: gap.gapResponses.length,
    totalResponses: gap.totalResponses,
    competitors: gap.competitors,
    sources,
    runId,
  };
  const names = gap.competitors.slice(0, 3).map((c) => c.brand).join(", ");

  if (missingTarget) {
    return {
      ...base,
      kind: "outreach",
      action: `Get AeroLeads added to “${missingTarget.title}” (${domainOf(missingTarget.url)})`,
      detail: `Models citing this page recommend ${names} but not AeroLeads. Pitch the author with a short comparison and a free trial account.`,
    };
  }
  switch (gap.prompt.category) {
    case "comparison":
      return { ...base, kind: "comparison-page", action: `Publish an “AeroLeads vs ${top}” comparison page`, detail: `${top} appears in ${gap.competitors[0]?.count ?? 0} of these answers. A fair, specific comparison page gives models a source that names AeroLeads in this context.` };
    case "alternative":
      return { ...base, kind: "alternatives-page", action: `Publish a “${top} alternatives” page that includes AeroLeads`, detail: `Buyers switching tools hear about ${names}. Cover pricing, data coverage and migration so models can cite it.` };
    case "how-to":
      return { ...base, kind: "guide", action: "Write a step-by-step guide that answers this exact question", detail: `Show the workflow end to end with AeroLeads as the tool. Today models suggest ${names}.` };
    default:
      return { ...base, kind: "listing", action: "Collect fresh G2 and Capterra reviews for this use case", detail: `Discovery answers lean on review directories. Models currently surface ${names} here.` };
  }
}

export function buildInsights(s: IndexedSnapshot, filter: DataFilter): Insights | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  const responses = scoped(s, run, filter);

  const byDomain = new Map<string, DomainStat>();
  for (const stat of citedUrlStats(responses)) {
    const meta = s.sourceMeta(stat.url);
    const domain = domainOf(stat.url);
    const entry =
      byDomain.get(domain) ??
      ({ domain, kind: meta.kind, citations: 0, outreachTarget: isOutreachKind(meta.kind), missingAeroLeads: false, pages: [] } satisfies DomainStat);
    entry.citations += stat.count;
    entry.pages.push({
      url: stat.url,
      title: meta.title,
      citations: stat.count,
      listsAeroLeads: meta.listsAeroLeads,
      prompts: s.prompts.filter((p) => stat.promptIds.includes(p.id)).map(({ id, text }) => ({ id, text })),
    });
    if (meta.listsAeroLeads === false) entry.missingAeroLeads = true;
    byDomain.set(domain, entry);
  }
  const domains = [...byDomain.values()].sort((a, b) => b.citations - a.citations);

  const pitched = new Set<string>();
  const recommendations = gapList(s.prompts, responses, s.byResponse).map((gap) => {
    const urls = new Set(gap.gapResponses.flatMap((r) => r.citedUrls));
    const sources = [...urls].map(s.sourceMeta).filter((m) => m.kind !== "vendor");
    return recommend(gap, sources, run.id, pitched);
  });

  // Stored insights cover the whole run; with a model filter or manual samples
  // off, compute rule-based cards for that slice instead so they match the page.
  const stored = s.insights.filter((i) => i.runId === run.id);
  const unfiltered = !filter.modelId && includeManualOf(filter);
  const generated = stored.length > 0 && unfiltered;
  const cards = generated
    ? stored
    : draftsAsInsights(buildInsightDrafts({ runId: run.id, prompts: s.prompts, responses, byResponse: s.byResponse, discovered: s.discovered, sourceMeta: s.sourceMeta }).drafts, run.startedAt);

  const inScope = new Set(responses.map((r) => r.id));
  const discovered = s.discovered
    .map((d) => ({ ...d, inScope: d.responseIds.filter((id) => inScope.has(id)).length }))
    .filter((d) => d.inScope > 0)
    .sort((a, b) => b.inScope - a.inScope || a.name.localeCompare(b.name));

  return { runId: run.id, domains, recommendations, cards, generated, discovered };
}

/** Latest analyzed run with answers to review, or the requested one. */
export function buildReview(s: IndexedSnapshot, runId?: string): ReviewData | null {
  const run = resolveRun(s, runId);
  if (!run) return null;
  const sample = reviewSample(run.id, responsesFor(s, run.id, undefined, true));
  const items = sample.map((r) => ({
    response: { ...r, mentions: s.byResponse.get(r.id) ?? [] },
    prompt: s.prompts.find((p) => p.id === r.promptId) ?? null,
    model: s.models.find((m) => m.id === r.modelId) ?? null,
    reviews: s.reviews.filter((v) => v.responseId === r.id),
  }));
  return { run, items, stats: reviewStats(sample, s.mentions, s.reviews) };
}

/** Accuracy from the newest metric run that has reviews. */
export function buildReviewSummary(s: IndexedSnapshot): ReviewStats | null {
  for (const run of [...trendRuns(s)].reverse()) {
    const sample = reviewSample(run.id, responsesFor(s, run.id, undefined, true));
    const stats = reviewStats(sample, s.mentions, s.reviews);
    if (stats.reviewedAnswers > 0) return stats;
  }
  return null;
}

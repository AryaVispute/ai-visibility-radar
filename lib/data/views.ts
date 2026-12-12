/**
 * Builds every page's data from a raw snapshot. Shared by the mock and Supabase
 * sources so view logic exists once; all metrics come from lib/metrics.ts.
 */
import {
  averagePosition,
  brandModelMatrix,
  citedUrlStats,
  domainOf,
  gapList,
  indexMentions,
  mentionRate,
  promptsWithBrand,
  rateByModel,
  shareOfVoice,
  type GapItem,
  type ShareOfVoiceRow,
} from "../metrics";
import { isOutreachKind, type SourceMeta } from "../sources";
import { OWN_BRAND, type DataFilter, type Mention, type Model, type Prompt, type Response, type Run } from "../types";
import type {
  BrandModelMatrix,
  DashboardStats,
  DomainStat,
  FilterOptions,
  Insights,
  Recommendation,
  RunDetail,
  RunSummary,
  TrendPoint,
} from "./types";

/** Raw records a source has loaded. */
export interface Snapshot {
  prompts: Prompt[];
  models: Model[];
  runs: Run[];
  responses: Response[];
  mentions: Mention[];
  /** How to describe a cited URL (curated catalog in mock, heuristic in Supabase). */
  sourceMeta: (url: string) => SourceMeta;
}

/** Snapshot plus lookups computed once per load. */
export interface IndexedSnapshot extends Snapshot {
  byResponse: Map<string, Mention[]>;
  /** All runs, oldest first. */
  sortedRuns: Run[];
  /**
   * Runs that feed metrics, oldest first: not dry runs, and brand mentions
   * already extracted. A run whose answers aren't analyzed yet would otherwise
   * show zeros that look like real data.
   */
  metricRuns: Run[];
}

export function indexSnapshot(s: Snapshot): IndexedSnapshot {
  const byResponse = indexMentions(s.mentions);
  const analyzed = new Set(s.responses.filter((r) => byResponse.has(r.id)).map((r) => r.runId));
  const sortedRuns = [...s.runs].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  return { ...s, byResponse, sortedRuns, metricRuns: sortedRuns.filter((r) => !r.isDryRun && analyzed.has(r.id)) };
}

/* ------------------------------------------------------------------ */
/* Scoping                                                             */
/* ------------------------------------------------------------------ */

/** The requested run, else the latest completed run, else the latest run (metric runs only). */
function resolveRun(s: IndexedSnapshot, runId?: string): Run | null {
  const runs = s.metricRuns;
  if (runs.length === 0) return null;
  return runs.find((r) => r.id === runId) ?? [...runs].reverse().find((r) => r.status === "completed") ?? runs[runs.length - 1];
}

function resolveModel(s: IndexedSnapshot, modelId?: string): Model | undefined {
  return s.models.find((m) => m.id === modelId);
}

/** Answers that count toward metrics: status "ok" only (errors and skips have no text). */
function responsesFor(s: IndexedSnapshot, runId: string, modelId?: string): Response[] {
  return s.responses.filter((r) => r.runId === runId && r.status === "ok" && (!modelId || r.modelId === modelId));
}

function mentionsFor(s: IndexedSnapshot, responses: Response[]): Mention[] {
  return responses.flatMap((r) => s.byResponse.get(r.id) ?? []);
}

function ownShareOf(mentions: Mention[]): number {
  return shareOfVoice(mentions).find((r) => r.brand === OWN_BRAND)?.share ?? 0;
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
    models: modelsInRun(s, run.id),
    selectedRunId: run.id,
    selectedModelId: resolveModel(s, filter.modelId)?.id ?? null,
  };
}

export function buildDashboardStats(s: IndexedSnapshot, filter: DataFilter): DashboardStats | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  const model = resolveModel(s, filter.modelId) ?? null;
  const responses = responsesFor(s, run.id, model?.id);
  const mentions = mentionsFor(s, responses);
  const ownShare = ownShareOf(mentions);

  const prevRun = s.metricRuns[s.metricRuns.findIndex((r) => r.id === run.id) - 1];
  const ownShareDelta = prevRun ? ownShare - ownShareOf(mentionsFor(s, responsesFor(s, prevRun.id, model?.id))) : null;

  const runModels = modelsInRun(s, run.id);
  const ranked = rateByModel(responsesFor(s, run.id), s.byResponse, runModels);

  return {
    run,
    model,
    modelCount: runModels.length,
    responseCount: responses.length,
    ownShare,
    ownShareDelta,
    avgPosition: averagePosition(mentions),
    promptsAppearing: promptsWithBrand(responses, s.byResponse).size,
    promptsTotal: new Set(responses.map((r) => r.promptId)).size,
    bestModel: ranked[0] ?? null,
    worstModel: ranked[ranked.length - 1] ?? null,
  };
}

export function buildShareOfVoice(s: IndexedSnapshot, filter: DataFilter): ShareOfVoiceRow[] | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return shareOfVoice(mentionsFor(s, responsesFor(s, run.id, resolveModel(s, filter.modelId)?.id)));
}

export function buildBrandModelMatrix(s: IndexedSnapshot, filter: DataFilter): BrandModelMatrix | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  const model = resolveModel(s, filter.modelId);
  const models = model ? [model] : modelsInRun(s, run.id);
  return { models, cells: brandModelMatrix(responsesFor(s, run.id), s.byResponse, models) };
}

export function buildGapList(s: IndexedSnapshot, filter: DataFilter): GapItem[] | null {
  const run = resolveRun(s, filter.runId);
  if (!run) return null;
  return gapList(s.prompts, responsesFor(s, run.id, resolveModel(s, filter.modelId)?.id), s.byResponse);
}

export function buildTrend(s: IndexedSnapshot, filter: Pick<DataFilter, "modelId">): TrendPoint[] {
  const modelId = resolveModel(s, filter.modelId)?.id;
  return s.metricRuns
    .map((run) => ({ run, responses: responsesFor(s, run.id, modelId) }))
    .filter(({ responses }) => responses.length > 0)
    .map(({ run, responses }) => ({
      runId: run.id,
      startedAt: run.startedAt,
      share: ownShareOf(mentionsFor(s, responses)),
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
      const isAnalyzed = analyzed.has(run.id) || (run.isDryRun && mentions.length > 0);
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
  const responses = responsesFor(s, run.id, resolveModel(s, filter.modelId)?.id);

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

  return { domains, recommendations };
}

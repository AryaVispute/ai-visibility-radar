/**
 * Data access layer. Pages read data ONLY through these async functions.
 * They return mock data today; swap the bodies for Supabase queries later
 * without touching UI code.
 */
import { MENTIONS, MODELS, PROMPTS, RESPONSES, RUNS, SOURCES, type Source, type SourceKind } from "./mock-data";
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
  type MatrixCell,
  type ModelRate,
  type ShareOfVoiceRow,
} from "./metrics";
import { OWN_BRAND, type Brand, type DataFilter, type Mention, type Model, type Prompt, type Response, type Run } from "./types";

export type { GapItem, MatrixCell, ModelRate, ShareOfVoiceRow, Source, SourceKind };

/* ------------------------------------------------------------------ */
/* Internal helpers                                                    */
/* ------------------------------------------------------------------ */

const byResponse = indexMentions(MENTIONS);

function sortedRuns(): Run[] {
  return [...RUNS].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function resolveRun(runId?: string): Run {
  const runs = sortedRuns();
  return runs.find((r) => r.id === runId) ?? runs[runs.length - 1];
}

function resolveModel(modelId?: string): Model | undefined {
  return MODELS.find((m) => m.id === modelId);
}

function scopedResponses(filter: DataFilter): Response[] {
  const run = resolveRun(filter.runId);
  const model = resolveModel(filter.modelId);
  return RESPONSES.filter((r) => r.runId === run.id && (!model || r.modelId === model.id));
}

function mentionsFor(responses: Response[]): Mention[] {
  return responses.flatMap((r) => byResponse.get(r.id) ?? []);
}

function sourceFor(url: string): Source | undefined {
  return SOURCES.find((s) => s.url === url);
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export interface FilterOptions {
  runs: Run[];
  models: Model[];
  selectedRunId: string;
  selectedModelId: string | null;
}

/** Runs and models available to the dashboard filters, plus resolved selection. */
export async function getFilterOptions(filter: DataFilter = {}): Promise<FilterOptions> {
  return {
    runs: sortedRuns().reverse(),
    models: MODELS,
    selectedRunId: resolveRun(filter.runId).id,
    selectedModelId: resolveModel(filter.modelId)?.id ?? null,
  };
}

export async function getModels(): Promise<Model[]> {
  return MODELS;
}

export interface DashboardStats {
  run: Run;
  model: Model | null;
  responseCount: number;
  ownShare: number;
  /** Change in share vs the previous run, null for the first run. */
  ownShareDelta: number | null;
  avgPosition: number | null;
  promptsAppearing: number;
  promptsTotal: number;
  /** Best/worst model by AeroLeads mention rate in the selected run (ignores model filter). */
  bestModel: ModelRate | null;
  worstModel: ModelRate | null;
}

export async function getDashboardStats(filter: DataFilter = {}): Promise<DashboardStats> {
  const run = resolveRun(filter.runId);
  const responses = scopedResponses(filter);
  const mentions = mentionsFor(responses);
  const own = shareOfVoice(mentions).find((r) => r.brand === OWN_BRAND);

  const runs = sortedRuns();
  const prevRun = runs[runs.findIndex((r) => r.id === run.id) - 1];
  let ownShareDelta: number | null = null;
  if (prevRun) {
    const prev = shareOfVoice(mentionsFor(scopedResponses({ ...filter, runId: prevRun.id }))).find((r) => r.brand === OWN_BRAND);
    ownShareDelta = (own?.share ?? 0) - (prev?.share ?? 0);
  }

  const runResponses = RESPONSES.filter((r) => r.runId === run.id);
  const ranked = rateByModel(runResponses, byResponse, MODELS);

  return {
    run,
    model: resolveModel(filter.modelId) ?? null,
    responseCount: responses.length,
    ownShare: own?.share ?? 0,
    ownShareDelta,
    avgPosition: averagePosition(mentions),
    promptsAppearing: promptsWithBrand(responses, byResponse).size,
    promptsTotal: new Set(responses.map((r) => r.promptId)).size,
    bestModel: ranked[0] ?? null,
    worstModel: ranked[ranked.length - 1] ?? null,
  };
}

export async function getShareOfVoice(filter: DataFilter = {}): Promise<ShareOfVoiceRow[]> {
  return shareOfVoice(mentionsFor(scopedResponses(filter)));
}

export interface BrandModelMatrix {
  models: Model[];
  cells: MatrixCell[];
}

/** Mention rate for every brand × model in the selected run. */
export async function getBrandModelMatrix(filter: DataFilter = {}): Promise<BrandModelMatrix> {
  const run = resolveRun(filter.runId);
  const model = resolveModel(filter.modelId);
  const models = model ? [model] : MODELS;
  const responses = RESPONSES.filter((r) => r.runId === run.id);
  return { models, cells: brandModelMatrix(responses, byResponse, models) };
}

export async function getGapList(filter: DataFilter = {}): Promise<GapItem[]> {
  return gapList(PROMPTS, scopedResponses(filter), byResponse);
}

export interface TrendPoint {
  runId: string;
  startedAt: string;
  share: number;
  mentionRate: number;
}

/** AeroLeads share of voice and mention rate for every run (respects model filter only). */
export async function getTrend(filter: Pick<DataFilter, "modelId"> = {}): Promise<TrendPoint[]> {
  return sortedRuns().map((run) => {
    const responses = scopedResponses({ runId: run.id, modelId: filter.modelId });
    const share = shareOfVoice(mentionsFor(responses)).find((r) => r.brand === OWN_BRAND)?.share ?? 0;
    return { runId: run.id, startedAt: run.startedAt, share, mentionRate: mentionRate(responses, byResponse) };
  });
}

export interface RunSummary extends Run {
  number: number;
  responseCount: number;
  promptCount: number;
  modelCount: number;
  ownShare: number;
  verifiedRate: number;
}

/** All runs, newest first, with summary counts. */
export async function getRuns(): Promise<RunSummary[]> {
  return sortedRuns()
    .map((run, i) => {
      const responses = RESPONSES.filter((r) => r.runId === run.id);
      const mentions = mentionsFor(responses);
      return {
        ...run,
        number: i + 1,
        responseCount: responses.length,
        promptCount: new Set(responses.map((r) => r.promptId)).size,
        modelCount: new Set(responses.map((r) => r.modelId)).size,
        ownShare: shareOfVoice(mentions).find((r) => r.brand === OWN_BRAND)?.share ?? 0,
        verifiedRate: mentions.length ? mentions.filter((m) => m.verified).length / mentions.length : 0,
      };
    })
    .reverse();
}

export interface ResponseDetail extends Response {
  mentions: Mention[];
}

export interface RunDetail {
  run: RunSummary;
  prompts: Prompt[];
  models: Model[];
  responses: ResponseDetail[];
}

export async function getRunDetail(id: string): Promise<RunDetail | null> {
  const run = (await getRuns()).find((r) => r.id === id);
  if (!run) return null;
  const responses = RESPONSES.filter((r) => r.runId === id).map((r) => ({
    ...r,
    mentions: byResponse.get(r.id) ?? [],
  }));
  const promptIds = new Set(responses.map((r) => r.promptId));
  return { run, prompts: PROMPTS.filter((p) => promptIds.has(p.id)), models: MODELS, responses };
}

export async function getPrompts(): Promise<Prompt[]> {
  return PROMPTS;
}

export interface DomainStat {
  domain: string;
  kind: SourceKind;
  citations: number;
  /** Listicles and review directories are worth pitching for inclusion. */
  outreachTarget: boolean;
  /** At least one cited page on this domain doesn't list AeroLeads. */
  missingAeroLeads: boolean;
  pages: { url: string; title: string; citations: number; listsAeroLeads: boolean | null; prompts: Pick<Prompt, "id" | "text">[] }[];
}

export type RecommendationKind = "outreach" | "comparison-page" | "alternatives-page" | "guide" | "listing";

export interface Recommendation {
  id: string;
  kind: RecommendationKind;
  action: string;
  detail: string;
  prompt: Prompt;
  gapResponses: number;
  totalResponses: number;
  competitors: { brand: Brand; count: number }[];
  sources: Source[];
  /** Run used, so the UI can link to evidence. */
  runId: string;
}

export interface Insights {
  domains: DomainStat[];
  recommendations: Recommendation[];
}

function recommend(gap: GapItem, sources: Source[], runId: string, pitched: Set<string>): Recommendation {
  const top = gap.competitors[0]?.brand ?? "Apollo";
  // Suggest each outreach target once; later gaps fall through to content actions.
  const missingTarget = sources.find(
    (s) => (s.kind === "listicle" || s.kind === "review-directory") && s.listsAeroLeads === false && !pitched.has(s.url),
  );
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

/** Top cited domains and content recommendations per gap. */
export async function getInsights(filter: DataFilter = {}): Promise<Insights> {
  const run = resolveRun(filter.runId);
  const responses = scopedResponses(filter);

  const byDomain = new Map<string, DomainStat>();
  for (const stat of citedUrlStats(responses)) {
    const source = sourceFor(stat.url);
    const domain = domainOf(stat.url);
    const kind: SourceKind = source?.kind ?? "vendor";
    const entry =
      byDomain.get(domain) ??
      ({ domain, kind, citations: 0, outreachTarget: kind === "listicle" || kind === "review-directory", missingAeroLeads: false, pages: [] } satisfies DomainStat);
    entry.citations += stat.count;
    entry.pages.push({ url: stat.url, title: source?.title ?? domain, citations: stat.count, listsAeroLeads: source?.listsAeroLeads ?? null, prompts: PROMPTS.filter((p) => stat.promptIds.includes(p.id)).map(({ id, text }) => ({ id, text })) });
    if (source?.listsAeroLeads === false) entry.missingAeroLeads = true;
    byDomain.set(domain, entry);
  }
  const domains = [...byDomain.values()].sort((a, b) => b.citations - a.citations);

  const pitched = new Set<string>();
  const recommendations = gapList(PROMPTS, responses, byResponse).map((gap) => {
    const urls = new Set(gap.gapResponses.flatMap((r) => r.citedUrls));
    const sources = [...urls].map(sourceFor).filter((s): s is Source => !!s && s.kind !== "vendor");
    return recommend(gap, sources, run.id, pitched);
  });

  return { domains, recommendations };
}

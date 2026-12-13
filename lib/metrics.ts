/**
 * Pure metric functions. Inputs are raw records; nothing here reads mock data
 * directly, so the same code works on Supabase rows. Every rate carries its n
 * (the count it was computed from); n below LOW_SAMPLE_N is flagged.
 */
import { BRANDS, OWN_BRAND, type Brand, type Mention, type Model, type Prompt, type Response, type ResponseSource } from "./types";

/** Below this many observations a number is shown with a "low sample" flag. */
export const LOW_SAMPLE_N = 5;

export function isLowSample(n: number): boolean {
  return n < LOW_SAMPLE_N;
}

export function isRecommended(m: Mention): boolean {
  return m.mentionType === "recommended";
}

export interface ShareOfVoiceRow {
  brand: Brand;
  /** Times this brand was recommended. */
  recommended: number;
  /** 0..1 share of all recommendations of tracked brands. */
  share: number;
  /** All recommendations of tracked brands (the denominator). */
  n: number;
}

/** A value with the number of observations behind it. */
export interface Measured {
  value: number | null;
  n: number;
}

export interface MatrixCell {
  brand: Brand;
  modelId: string;
  /** 0..1 share of the model's responses that mention the brand. */
  rate: number;
  mentioned: number;
  total: number;
}

export interface GapItem {
  prompt: Prompt;
  /** Responses where ≥2 competitors were recommended and AeroLeads was not. */
  gapResponses: Response[];
  /** Responses for this prompt in scope. */
  totalResponses: number;
  /** Competitors recommended in gap responses, most frequent first. */
  competitors: { brand: Brand; count: number }[];
  /** 0..1 rate AeroLeads is mentioned across this prompt's responses. */
  ownRate: number;
}

export interface SourceComparisonRow {
  source: ResponseSource;
  /** Answers from this source on the shared prompts. */
  answers: number;
  /** 0..1 answers recommending AeroLeads. */
  ownRecommendRate: number;
  /** 0..1 answers mentioning AeroLeads in any way. */
  ownMentionRate: number;
  /** AeroLeads' share of recommendations, with its denominator. */
  ownShare: number;
  shareN: number;
  /** Mean number of tracked brands recommended per answer. */
  brandsPerAnswer: number;
}

export interface SourceComparison {
  /** Prompts answered by both API models and manual samples. */
  sharedPrompts: number;
  rows: SourceComparisonRow[];
}

export interface ModelRate {
  model: Model;
  rate: number;
  /** Answers from this model that name the brand. */
  hits: number;
  /** Answers from this model. */
  n: number;
}

/** Group mentions by response id for fast lookup. */
export function indexMentions(mentions: Mention[]): Map<string, Mention[]> {
  const map = new Map<string, Mention[]>();
  for (const m of mentions) {
    const list = map.get(m.responseId);
    if (list) list.push(m);
    else map.set(m.responseId, [m]);
  }
  return map;
}

/**
 * Share of voice: each brand's share of all "recommended" mentions of tracked
 * brands (mentioned-only and warned-against don't count), largest first.
 */
export function shareOfVoice(mentions: Mention[]): ShareOfVoiceRow[] {
  const recs = mentions.filter(isRecommended);
  const counts = new Map<Brand, number>(BRANDS.map((b) => [b, 0]));
  for (const m of recs) counts.set(m.brand, (counts.get(m.brand) ?? 0) + 1);
  const n = recs.length;
  return BRANDS.map((brand) => {
    const recommended = counts.get(brand) ?? 0;
    return { brand, recommended, share: n ? recommended / n : 0, n };
  }).sort((a, b) => b.share - a.share || a.brand.localeCompare(b.brand));
}

/** A brand's share of voice with its denominator. */
export function ownShareOfVoice(mentions: Mention[], brand: Brand = OWN_BRAND): Measured {
  const row = shareOfVoice(mentions).find((r) => r.brand === brand)!;
  return { value: row.n ? row.share : null, n: row.n };
}

/** Mean 1-based position among tracked brands where the brand was recommended. */
export function averagePosition(mentions: Mention[], brand: Brand = OWN_BRAND): Measured {
  const own = mentions.filter((m) => m.brand === brand && isRecommended(m));
  if (own.length === 0) return { value: null, n: 0 };
  return { value: own.reduce((sum, m) => sum + m.position, 0) / own.length, n: own.length };
}

/** Share of responses that mention a brand at least once. */
export function mentionRate(responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): number {
  if (responses.length === 0) return 0;
  const hits = responses.filter((r) => byResponse.get(r.id)?.some((m) => m.brand === brand)).length;
  return hits / responses.length;
}

/** Share of responses that recommend a brand. */
export function recommendRate(responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): number {
  if (responses.length === 0) return 0;
  return responses.filter((r) => byResponse.get(r.id)?.some((m) => m.brand === brand && isRecommended(m))).length / responses.length;
}

/** Distinct prompts in which a brand appears at least once. */
export function promptsWithBrand(responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): Set<string> {
  const ids = new Set<string>();
  for (const r of responses) {
    if (byResponse.get(r.id)?.some((m) => m.brand === brand)) ids.add(r.promptId);
  }
  return ids;
}

/** Brand × model mention-rate matrix. */
export function brandModelMatrix(responses: Response[], byResponse: Map<string, Mention[]>, models: Model[]): MatrixCell[] {
  const cells: MatrixCell[] = [];
  for (const model of models) {
    const own = responses.filter((r) => r.modelId === model.id);
    for (const brand of BRANDS) {
      const mentioned = own.filter((r) => byResponse.get(r.id)?.some((m) => m.brand === brand)).length;
      cells.push({ brand, modelId: model.id, mentioned, total: own.length, rate: own.length ? mentioned / own.length : 0 });
    }
  }
  return cells;
}

/** AeroLeads mention rate per model, highest first. */
export function rateByModel(responses: Response[], byResponse: Map<string, Mention[]>, models: Model[], brand: Brand = OWN_BRAND): ModelRate[] {
  return models
    .map((model) => {
      const own = responses.filter((r) => r.modelId === model.id);
      const hits = own.filter((r) => byResponse.get(r.id)?.some((m) => m.brand === brand)).length;
      return { model, rate: mentionRate(own, byResponse, brand), hits, n: own.length };
    })
    .sort((a, b) => b.rate - a.rate);
}

/** True when a response recommends ≥ minCompetitors competitors but doesn't recommend the brand. */
export function isGapResponse(mentions: Mention[] | undefined, brand: Brand = OWN_BRAND, minCompetitors = 2): boolean {
  if (!mentions) return false;
  const recs = mentions.filter(isRecommended);
  if (recs.some((m) => m.brand === brand)) return false;
  return new Set(recs.map((m) => m.brand)).size >= minCompetitors;
}

/** Prompts where competitors are recommended but AeroLeads is not, worst first. */
export function gapList(prompts: Prompt[], responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): GapItem[] {
  const items: GapItem[] = [];
  for (const prompt of prompts) {
    const own = responses.filter((r) => r.promptId === prompt.id);
    const gapResponses = own.filter((r) => isGapResponse(byResponse.get(r.id), brand));
    if (gapResponses.length === 0) continue;
    const counts = new Map<Brand, number>();
    for (const r of gapResponses) {
      for (const m of byResponse.get(r.id) ?? []) if (isRecommended(m)) counts.set(m.brand, (counts.get(m.brand) ?? 0) + 1);
    }
    items.push({
      prompt,
      gapResponses,
      totalResponses: own.length,
      competitors: [...counts].map(([b, count]) => ({ brand: b, count })).sort((a, b) => b.count - a.count),
      ownRate: mentionRate(own, byResponse, brand),
    });
  }
  return items.sort(
    (a, b) =>
      b.gapResponses.length - a.gapResponses.length ||
      b.gapResponses.length / b.totalResponses - a.gapResponses.length / a.totalResponses ||
      a.ownRate - b.ownRate,
  );
}

/**
 * API answers vs manual samples, on the prompts both answered, so the two are
 * compared like for like and never mixed silently.
 */
export function compareSources(responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): SourceComparison {
  const promptsBy = (src: ResponseSource) => new Set(responses.filter((r) => r.source === src).map((r) => r.promptId));
  const api = promptsBy("api");
  const shared = new Set([...promptsBy("manual")].filter((id) => api.has(id)));
  const rows = (["api", "manual"] as const).map((source) => {
    const own = responses.filter((r) => r.source === source && shared.has(r.promptId));
    const mentions = own.flatMap((r) => byResponse.get(r.id) ?? []);
    const share = ownShareOfVoice(mentions, brand);
    return {
      source,
      answers: own.length,
      ownRecommendRate: recommendRate(own, byResponse, brand),
      ownMentionRate: mentionRate(own, byResponse, brand),
      ownShare: share.value ?? 0,
      shareN: share.n,
      brandsPerAnswer: own.length ? mentions.filter(isRecommended).length / own.length : 0,
    };
  });
  return { sharedPrompts: shared.size, rows };
}

/** Domain of a URL without "www.". */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export interface CitedUrlStat {
  url: string;
  count: number;
  promptIds: string[];
}

/** How often each URL was cited, most cited first. */
export function citedUrlStats(responses: Response[]): CitedUrlStat[] {
  const map = new Map<string, { count: number; prompts: Set<string> }>();
  for (const r of responses) {
    for (const url of r.citedUrls) {
      const entry = map.get(url) ?? { count: 0, prompts: new Set<string>() };
      entry.count += 1;
      entry.prompts.add(r.promptId);
      map.set(url, entry);
    }
  }
  return [...map]
    .map(([url, e]) => ({ url, count: e.count, promptIds: [...e.prompts].sort() }))
    .sort((a, b) => b.count - a.count);
}

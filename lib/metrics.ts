/**
 * Pure metric functions. Inputs are raw records; nothing here reads mock data
 * directly, so the same code works on Supabase rows later.
 */
import { BRANDS, OWN_BRAND, type Brand, type Mention, type Model, type Prompt, type Response } from "./types";

export interface ShareOfVoiceRow {
  brand: Brand;
  mentions: number;
  /** 0..1 share of all brand mentions. */
  share: number;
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

export interface ModelRate {
  model: Model;
  rate: number;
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

/** Share of all brand mentions each brand received, largest first. */
export function shareOfVoice(mentions: Mention[]): ShareOfVoiceRow[] {
  const counts = new Map<Brand, number>(BRANDS.map((b) => [b, 0]));
  for (const m of mentions) counts.set(m.brand, (counts.get(m.brand) ?? 0) + 1);
  const total = mentions.length;
  return BRANDS.map((brand) => {
    const n = counts.get(brand) ?? 0;
    return { brand, mentions: n, share: total ? n / total : 0 };
  }).sort((a, b) => b.share - a.share);
}

/** Mean 1-based position of a brand across its mentions, or null if never mentioned. */
export function averagePosition(mentions: Mention[], brand: Brand = OWN_BRAND): number | null {
  const own = mentions.filter((m) => m.brand === brand);
  if (own.length === 0) return null;
  return own.reduce((sum, m) => sum + m.position, 0) / own.length;
}

/** Share of responses that mention a brand at least once. */
export function mentionRate(responses: Response[], byResponse: Map<string, Mention[]>, brand: Brand = OWN_BRAND): number {
  if (responses.length === 0) return 0;
  const hits = responses.filter((r) => byResponse.get(r.id)?.some((m) => m.brand === brand)).length;
  return hits / responses.length;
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
    .map((model) => ({ model, rate: mentionRate(responses.filter((r) => r.modelId === model.id), byResponse, brand) }))
    .sort((a, b) => b.rate - a.rate);
}

/** True when a response recommends ≥ minCompetitors competitors but not the brand. */
export function isGapResponse(mentions: Mention[] | undefined, brand: Brand = OWN_BRAND, minCompetitors = 2): boolean {
  if (!mentions) return false;
  if (mentions.some((m) => m.brand === brand)) return false;
  return new Set(mentions.map((m) => m.brand)).size >= minCompetitors;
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
      for (const m of byResponse.get(r.id) ?? []) counts.set(m.brand, (counts.get(m.brand) ?? 0) + 1);
    }
    items.push({
      prompt,
      gapResponses,
      totalResponses: own.length,
      competitors: [...counts].map(([b, count]) => ({ brand: b, count })).sort((a, b) => b.count - a.count),
      ownRate: mentionRate(own, byResponse, brand),
    });
  }
  return items.sort((a, b) => b.gapResponses.length / b.totalResponses - a.gapResponses.length / a.totalResponses || a.ownRate - b.ownRate);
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

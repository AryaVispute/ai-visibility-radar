/**
 * Mock data source: seeded demo data held in memory. Prompt edits change an
 * in-memory list that resets when the server restarts.
 */
import { MENTIONS, MODELS, PROMPTS, RESPONSES, RUNS, SOURCES } from "../mock-data";
import { classifyUrl, type SourceMeta } from "../sources";
import type { DataFilter, Prompt } from "../types";
import { DuplicatePromptError, type DataSource, type PromptInput } from "./types";
import {
  buildBrandModelMatrix,
  buildDashboardStats,
  buildFilterOptions,
  buildGapList,
  buildInsights,
  buildReview,
  buildReviewSummary,
  buildRunDetail,
  buildSourceComparison,
  buildRuns,
  buildShareOfVoice,
  buildTrend,
  indexSnapshot,
  type IndexedSnapshot,
} from "./views";

let prompts: Prompt[] = [...PROMPTS];

function sourceMeta(url: string): SourceMeta {
  const known = SOURCES.find((s) => s.url === url);
  return known ? { url, title: known.title, kind: known.kind, listsAeroLeads: known.listsAeroLeads } : classifyUrl(url);
}

// Mentions and responses never change in mock mode, so index them once.
// No discovered brands, stored insights or hand reviews in the demo; insight cards are computed.
const base = indexSnapshot({ prompts, models: MODELS, runs: RUNS, responses: RESPONSES, mentions: MENTIONS, discovered: [], insights: [], reviews: [], sourceMeta });

function snapshot(): IndexedSnapshot {
  return { ...base, prompts };
}

function assertUnique(text: string, exceptId?: string) {
  if (prompts.some((p) => p.id !== exceptId && p.text.toLowerCase() === text.toLowerCase())) throw new DuplicatePromptError();
}

export const mockSource: DataSource = {
  async getFilterOptions(filter: DataFilter = {}) {
    return buildFilterOptions(snapshot(), filter);
  },
  async getModels() {
    return MODELS;
  },
  async getDashboardStats(filter = {}) {
    return buildDashboardStats(snapshot(), filter);
  },
  async getShareOfVoice(filter = {}) {
    return buildShareOfVoice(snapshot(), filter);
  },
  async getBrandModelMatrix(filter = {}) {
    return buildBrandModelMatrix(snapshot(), filter);
  },
  async getGapList(filter = {}) {
    return buildGapList(snapshot(), filter);
  },
  async getTrend(filter = {}) {
    return buildTrend(snapshot(), filter);
  },
  async getRuns() {
    return buildRuns(snapshot());
  },
  async getRunDetail(id) {
    return buildRunDetail(snapshot(), id);
  },
  async getPrompts() {
    return prompts;
  },
  async getInsights(filter = {}) {
    return buildInsights(snapshot(), filter);
  },
  async getSourceComparison(filter = {}) {
    return buildSourceComparison(snapshot(), filter);
  },
  async getReview(runId) {
    return buildReview(snapshot(), runId);
  },
  async getReviewSummary() {
    return buildReviewSummary(snapshot());
  },

  async createPrompt(input: PromptInput) {
    assertUnique(input.text);
    const prompt: Prompt = { id: `p-${crypto.randomUUID().slice(0, 8)}`, ...input, createdAt: new Date().toISOString() };
    prompts = [...prompts, prompt];
    return prompt;
  },
  async updatePrompt(id, input) {
    const existing = prompts.find((p) => p.id === id);
    if (!existing) return null;
    assertUnique(input.text, id);
    const updated = { ...existing, ...input };
    prompts = prompts.map((p) => (p.id === id ? updated : p));
    return updated;
  },
  async setPromptActive(id, active) {
    const existing = prompts.find((p) => p.id === id);
    if (!existing) return null;
    const updated = { ...existing, active };
    prompts = prompts.map((p) => (p.id === id ? updated : p));
    return updated;
  },
  async deletePrompt(id) {
    const before = prompts.length;
    prompts = prompts.filter((p) => p.id !== id);
    return prompts.length < before;
  },
  async addManualResponse() {
    throw new Error("Manual answers are saved to Supabase. Set DATA_SOURCE=supabase.");
  },
  async saveReview() {
    throw new Error("Reviews are saved to Supabase. Set DATA_SOURCE=supabase.");
  },
  async deleteReview() {
    throw new Error("Reviews are saved to Supabase. Set DATA_SOURCE=supabase.");
  },
};

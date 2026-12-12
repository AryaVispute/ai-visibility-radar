/** Return types shared by every data source. UI components depend only on these. */
import type { GapItem, MatrixCell, ModelRate, ShareOfVoiceRow } from "../metrics";
import type { SourceKind, SourceMeta } from "../sources";
import type { Brand, DataFilter, Mention, Model, Prompt, PromptCategory, Response, Run } from "../types";

export type { GapItem, MatrixCell, ModelRate, ShareOfVoiceRow, SourceKind, SourceMeta };

export interface FilterOptions {
  runs: Run[];
  models: Model[];
  selectedRunId: string;
  selectedModelId: string | null;
}

export interface DashboardStats {
  run: Run;
  model: Model | null;
  modelCount: number;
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

export interface BrandModelMatrix {
  models: Model[];
  cells: MatrixCell[];
}

export interface TrendPoint {
  runId: string;
  startedAt: string;
  share: number;
  mentionRate: number;
}

export interface RunSummary extends Run {
  number: number;
  /** Answers with text (API ok + manual). */
  responseCount: number;
  /** API task outcomes. */
  okCount: number;
  errorCount: number;
  skippedCount: number;
  /** API answers that stopped at the output-token cap. */
  truncatedCount: number;
  /** Answers pasted from free web apps. */
  manualCount: number;
  promptCount: number;
  modelCount: number;
  /** Brand mentions have been extracted for this run's answers. */
  analyzed: boolean;
  /** Null until the run is analyzed. */
  ownShare: number | null;
  verifiedRate: number | null;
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

export interface DomainStat {
  domain: string;
  kind: SourceKind;
  citations: number;
  /** Listicles and review directories are worth pitching for inclusion. */
  outreachTarget: boolean;
  /** At least one cited page on this domain is known not to list AeroLeads. */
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
  sources: SourceMeta[];
  /** Run used, so the UI can link to evidence. */
  runId: string;
}

export interface Insights {
  domains: DomainStat[];
  recommendations: Recommendation[];
}

export interface PromptInput {
  text: string;
  category: PromptCategory;
  active: boolean;
}

export interface ManualResponseInput {
  runId: string;
  promptId: string;
  modelId: string;
  rawText: string;
  citedUrls: string[];
}

/** Thrown when a manual model already has an answer for that prompt in that run. */
export class DuplicateManualResponseError extends Error {
  constructor() {
    super("This model already has an answer for this prompt in this run.");
    this.name = "DuplicateManualResponseError";
  }
}

/** Thrown when a prompt with the same text already exists. */
export class DuplicatePromptError extends Error {
  constructor() {
    super("This prompt is already in the bank.");
    this.name = "DuplicatePromptError";
  }
}

/**
 * Every data source implements this. Run-dependent reads return null when
 * there are no runs yet, so pages can show an empty state.
 */
export interface DataSource {
  getFilterOptions(filter?: DataFilter): Promise<FilterOptions | null>;
  getModels(): Promise<Model[]>;
  getDashboardStats(filter?: DataFilter): Promise<DashboardStats | null>;
  getShareOfVoice(filter?: DataFilter): Promise<ShareOfVoiceRow[] | null>;
  getBrandModelMatrix(filter?: DataFilter): Promise<BrandModelMatrix | null>;
  getGapList(filter?: DataFilter): Promise<GapItem[] | null>;
  getTrend(filter?: Pick<DataFilter, "modelId">): Promise<TrendPoint[]>;
  getRuns(): Promise<RunSummary[]>;
  getRunDetail(id: string): Promise<RunDetail | null>;
  getPrompts(): Promise<Prompt[]>;
  getInsights(filter?: DataFilter): Promise<Insights | null>;
  createPrompt(input: PromptInput): Promise<Prompt>;
  updatePrompt(id: string, input: PromptInput): Promise<Prompt | null>;
  setPromptActive(id: string, active: boolean): Promise<Prompt | null>;
  deletePrompt(id: string): Promise<boolean>;
  /** Saves an answer pasted from a free web app (source "manual"). */
  addManualResponse(input: ManualResponseInput): Promise<void>;
}

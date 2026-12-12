/**
 * Data access layer. Pages read and write data ONLY through these functions.
 * DATA_SOURCE picks the implementation: "mock" (lib/data/mock.ts, default) or
 * "supabase" (lib/data/supabase.ts). Both return the same types.
 */
import { dataSourceName } from "./config";
import { mockSource } from "./data/mock";
import { supabaseSource } from "./data/supabase";
import type { DataSource } from "./data/types";
import type { DataFilter } from "./types";

export * from "./data/types";
export { DATA_TAG } from "./data/supabase";

function source(): DataSource {
  return dataSourceName() === "supabase" ? supabaseSource : mockSource;
}

/* Reads. Run-dependent reads return null when no runs exist yet. */

export const getFilterOptions = (filter: DataFilter = {}) => source().getFilterOptions(filter);
export const getModels = () => source().getModels();
export const getDashboardStats = (filter: DataFilter = {}) => source().getDashboardStats(filter);
export const getShareOfVoice = (filter: DataFilter = {}) => source().getShareOfVoice(filter);
export const getBrandModelMatrix = (filter: DataFilter = {}) => source().getBrandModelMatrix(filter);
export const getGapList = (filter: DataFilter = {}) => source().getGapList(filter);
export const getTrend = (filter: Pick<DataFilter, "modelId" | "includeManual"> = {}) => source().getTrend(filter);
export const getRuns = () => source().getRuns();
export const getRunDetail = (id: string) => source().getRunDetail(id);
export const getPrompts = () => source().getPrompts();
export const getInsights = (filter: DataFilter = {}) => source().getInsights(filter);
export const getSourceComparison = (filter: DataFilter = {}) => source().getSourceComparison(filter);
export const getReview = (runId?: string) => source().getReview(runId);
export const getReviewSummary = () => source().getReviewSummary();

/* Writes. Call only from server actions, after checking admin access. */

export const createPrompt: DataSource["createPrompt"] = (input) => source().createPrompt(input);
export const updatePrompt: DataSource["updatePrompt"] = (id, input) => source().updatePrompt(id, input);
export const setPromptActive: DataSource["setPromptActive"] = (id, active) => source().setPromptActive(id, active);
export const deletePrompt: DataSource["deletePrompt"] = (id) => source().deletePrompt(id);
export const addManualResponse: DataSource["addManualResponse"] = (input) => source().addManualResponse(input);
export const saveReview: DataSource["saveReview"] = (input) => source().saveReview(input);
export const deleteReview: DataSource["deleteReview"] = (id) => source().deleteReview(id);

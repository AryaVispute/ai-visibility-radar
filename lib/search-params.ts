import type { DataFilter } from "./types";

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads ?run=, ?model= and ?manual=1 into a DataFilter (manual samples are opt-in). Unknown ids fall back in lib/data.ts. */
export function parseFilter(params: RawParams): DataFilter {
  return { runId: first(params.run), modelId: first(params.model), includeManual: first(params.manual) === "1" };
}

/** The query string for a filter, for links between dashboard pages. */
export function filterQuery(filter: DataFilter): string {
  const params = new URLSearchParams();
  if (filter.runId) params.set("run", filter.runId);
  if (filter.modelId) params.set("model", filter.modelId);
  if (filter.includeManual === true) params.set("manual", "1");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

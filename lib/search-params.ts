import type { DataFilter } from "./types";

type RawParams = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads ?run= and ?model= into a DataFilter. Unknown ids fall back in lib/data.ts. */
export function parseFilter(params: RawParams): DataFilter {
  return { runId: first(params.run), modelId: first(params.model) };
}

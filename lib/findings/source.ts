import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { getDashboardStats, getGapList, getInsights, getModels, getReviewSummary, getShareOfVoice, getSourceComparison } from "../data";
import { fillPlaceholders, findingsSections, type FindingsData } from "./placeholders";

async function readFindings(): Promise<string> {
  "use cache";
  return readFile(path.join(process.cwd(), "content", "findings.md"), "utf8");
}

/** Live values for every placeholder, from the default (latest official) run. Null before any run is analyzed. */
export async function getFindingsData(): Promise<FindingsData | null> {
  const [stats, sov, gaps, insights, review, comparison, models] = await Promise.all([
    getDashboardStats(),
    getShareOfVoice(),
    getGapList(),
    getInsights(),
    getReviewSummary(),
    getSourceComparison(),
    getModels(),
  ]);
  if (!stats || !sov || !gaps || !insights) return null;
  const inRun = new Set(stats.run.modelIds);
  return { stats, sov, gaps, insights, review, comparison, models: models.filter((m) => inRun.has(m.id)).map((m) => m.displayName) };
}

export interface RenderedFindings {
  draft: boolean;
  /** Section text by lowercased "## " heading, placeholders filled. */
  sections: Map<string, string>;
}

export async function getRenderedFindings(data: FindingsData): Promise<RenderedFindings> {
  const { draft, sections } = findingsSections(await readFindings());
  return { draft, sections: new Map([...sections].map(([k, v]) => [k, fillPlaceholders(v, data)])) };
}

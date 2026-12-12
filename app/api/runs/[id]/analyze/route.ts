import { z } from "zod";
import { AnalysisBusyError, analyzeRun } from "@/lib/analysis/analyze";
import { generateInsights } from "@/lib/insights";
import { firstIssue } from "@/lib/validation";
import { guardRunRequest, readJson, refreshData, runErrorResponse } from "../../http";

/**
 * Analysis runs in chunks: each request stops starting answers after ~50s.
 * The insights phase makes at most 10 paced free-model calls.
 */
export const maxDuration = 300;
const ANALYZE_DEADLINE_MS = 50_000;
const INSIGHTS_DEADLINE_MS = 200_000;

const bodySchema = z.object({ phase: z.enum(["analyze", "insights"]).default("analyze") });

/** POST /api/runs/[id]/analyze { phase } → one analysis chunk, or insight generation (admin only). */
export async function POST(request: Request, ctx: RouteContext<"/api/runs/[id]/analyze">) {
  const denied = await guardRunRequest();
  if (denied) return denied;
  const { id } = await ctx.params;
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  try {
    if (parsed.data.phase === "insights") {
      const summary = await generateInsights(id, { deadlineMs: INSIGHTS_DEADLINE_MS });
      refreshData();
      return Response.json(summary);
    }
    const progress = await analyzeRun(id, { deadlineMs: ANALYZE_DEADLINE_MS });
    refreshData();
    return Response.json(progress);
  } catch (err) {
    if (err instanceof AnalysisBusyError) return Response.json({ error: err.message }, { status: 409 });
    return runErrorResponse(err);
  }
}

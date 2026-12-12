import { processRun, resumeSkipped } from "@/lib/runner";
import { firstIssue, processRunSchema } from "@/lib/validation";
import { guardRunRequest, readJson, refreshData, runErrorResponse } from "../../http";

/**
 * A chunk stops starting tasks after ~50s. A task already in flight can take
 * up to 90s (call timeout), so the function may run past the deadline.
 */
export const maxDuration = 150;
const CHUNK_DEADLINE_MS = 50_000;

/** POST /api/runs/[id]/process { resumeSkipped } → processes one chunk (admin only). */
export async function POST(request: Request, ctx: RouteContext<"/api/runs/[id]/process">) {
  const denied = await guardRunRequest();
  if (denied) return denied;
  const { id } = await ctx.params;
  const parsed = processRunSchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  try {
    const reset = parsed.data.resumeSkipped ? await resumeSkipped(id) : 0;
    const progress = await processRun(id, { deadlineMs: CHUNK_DEADLINE_MS });
    refreshData();
    return Response.json({ ...progress, reset });
  } catch (err) {
    return runErrorResponse(err);
  }
}

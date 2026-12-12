import { createRun } from "@/lib/runner";
import { firstIssue, startRunSchema } from "@/lib/validation";
import { guardRunRequest, readJson, refreshData, runErrorResponse } from "./http";

/** POST /api/runs { dryRun } → creates a run (admin only). Process it with /api/runs/[id]/process. */
export async function POST(request: Request) {
  const denied = await guardRunRequest();
  if (denied) return denied;
  const parsed = startRunSchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  try {
    const progress = await createRun(parsed.data);
    refreshData();
    return Response.json(progress, { status: 201 });
  } catch (err) {
    return runErrorResponse(err);
  }
}

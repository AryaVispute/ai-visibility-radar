import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { ContentBusyError, ContentTablesMissingError, processRun, startRun, unfinishedRunId } from "@/lib/actions/content/store";
import { YouTubeKeyMissingError, YouTubeLimitError } from "@/lib/actions/content/youtube";
import { SearchKeyMissingError, SearchLimitError } from "@/lib/actions/mention-gaps/serper";
import { firstIssue } from "@/lib/validation";
import { readJson, refreshData } from "../../runs/http";

/**
 * POST /api/actions/content (admin only)
 *   { action: "start" }             resume an unfinished run, or collect signals (≤12 Google + ≤6 YouTube searches) and store topics
 *   { action: "process", runId }    ~50 s of drafting with free models
 * Nothing is posted: drafts wait for an admin to approve them.
 */
export const maxDuration = 300;
const PROCESS_DEADLINE_MS = 50_000;

const bodySchema = z.discriminatedUnion("action", [z.object({ action: z.literal("start") }), z.object({ action: z.literal("process"), runId: z.uuid() })]);

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: "View only. Sign in as admin to run the Content Engine." }, { status: 403 });
  if (isDemoData()) return Response.json({ error: "Runs are stored in Supabase: set DATA_SOURCE=supabase." }, { status: 409 });
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  try {
    if (parsed.data.action === "start") {
      const resumed = await unfinishedRunId();
      const runId = resumed ?? (await startRun("admin"));
      if (!resumed) refreshData();
      return Response.json({ runId, resumed: !!resumed });
    }
    const progress = await processRun(parsed.data.runId, PROCESS_DEADLINE_MS);
    if (progress.status === "done") refreshData();
    return Response.json(progress);
  } catch (err) {
    if (
      err instanceof ContentTablesMissingError ||
      err instanceof ContentBusyError ||
      err instanceof SearchKeyMissingError ||
      err instanceof SearchLimitError ||
      err instanceof YouTubeKeyMissingError ||
      err instanceof YouTubeLimitError
    ) {
      return Response.json({ error: err.message }, { status: 409 });
    }
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : "The run failed. Check the server log." }, { status: 500 });
  }
}

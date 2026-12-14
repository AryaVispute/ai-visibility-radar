import { z } from "zod";
import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { AuditBusyError, AuditTablesMissingError, processAudit, startAudit, unfinishedAuditId } from "@/lib/actions/index-audit/store";
import { firstIssue } from "@/lib/validation";
import { readJson, refreshData } from "../../runs/http";

/**
 * POST /api/actions/index-audit (admin only)
 *   { action: "start" }               resume an unfinished audit, or read robots.txt + sitemaps and store a new sample
 *   { action: "process", auditId }    check pending pages for ~50 s (1 request/s), finish when none are left
 */
export const maxDuration = 300;
const PROCESS_DEADLINE_MS = 50_000;

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("process"), auditId: z.uuid() }),
]);

export async function POST(request: Request) {
  if (!(await isAdmin())) return Response.json({ error: "View only. Sign in as admin to run the audit." }, { status: 403 });
  if (isDemoData()) return Response.json({ error: "The audit stores results in Supabase: set DATA_SOURCE=supabase." }, { status: 409 });
  const parsed = bodySchema.safeParse(await readJson(request));
  if (!parsed.success) return Response.json({ error: firstIssue(parsed.error) }, { status: 400 });
  try {
    if (parsed.data.action === "start") {
      const resumed = await unfinishedAuditId();
      const auditId = resumed ?? (await startAudit());
      return Response.json({ auditId, resumed: !!resumed });
    }
    const progress = await processAudit(parsed.data.auditId, PROCESS_DEADLINE_MS);
    if (progress.status === "done") refreshData();
    return Response.json(progress);
  } catch (err) {
    if (err instanceof AuditTablesMissingError) return Response.json({ error: err.message }, { status: 409 });
    if (err instanceof AuditBusyError) return Response.json({ error: err.message }, { status: 409 });
    console.error(err);
    return Response.json({ error: err instanceof Error ? err.message : "The audit failed. Check the server log." }, { status: 500 });
  }
}

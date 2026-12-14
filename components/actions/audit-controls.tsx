import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { RunAuditButton } from "./run-audit-button";

/** Admin-only "Run audit" button; visitors see nothing. Reads the admin cookie: render inside Suspense. */
export async function AuditControls() {
  if (!(await isAdmin())) return null;
  return <RunAuditButton blocker={isDemoData() ? "Set DATA_SOURCE=supabase to store audits." : null} />;
}

import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { MentionGapsRunButton } from "./run-button";

/** Admin-only Run button; visitors see nothing. Reads the admin cookie: render inside Suspense. */
export async function MentionGapsControls() {
  if (!(await isAdmin())) return null;
  return <MentionGapsRunButton blocker={isDemoData() ? "Set DATA_SOURCE=supabase to store runs." : null} />;
}

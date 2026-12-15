import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { ContentRunButton } from "./run-button";

/** Admin-only Run button; visitors see nothing. Reads the admin cookie: render inside Suspense. */
export async function ContentControls() {
  if (!(await isAdmin())) return null;
  return <ContentRunButton blocker={isDemoData() ? "Set DATA_SOURCE=supabase to store runs." : null} />;
}

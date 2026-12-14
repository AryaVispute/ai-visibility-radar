import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { CommunityRunButton } from "./run-button";

/** Admin-only Run button; visitors see nothing. Reads the admin cookie: render inside Suspense. */
export async function CommunityControls() {
  if (!(await isAdmin())) return null;
  return <CommunityRunButton blocker={isDemoData() ? "Set DATA_SOURCE=supabase to store runs." : null} />;
}

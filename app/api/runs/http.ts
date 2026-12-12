import "server-only";
import { revalidateTag } from "next/cache";
import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { DATA_TAG } from "@/lib/data";
import { RunBusyError, RunNotFoundError } from "@/lib/runner";

/** Shared guard for run endpoints: admin cookie and Supabase mode required. */
export async function guardRunRequest(): Promise<Response | null> {
  if (!(await isAdmin())) return Response.json({ error: "View only. Sign in as admin to run models." }, { status: 403 });
  if (isDemoData()) return Response.json({ error: "Runs need DATA_SOURCE=supabase. Demo data is never sent to models." }, { status: 409 });
  return null;
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

/** Maps runner errors to HTTP responses and refreshes cached pages. */
export function runErrorResponse(err: unknown): Response {
  if (err instanceof RunBusyError) return Response.json({ error: err.message }, { status: 409 });
  if (err instanceof RunNotFoundError) return Response.json({ error: err.message }, { status: 404 });
  console.error(err);
  return Response.json({ error: err instanceof Error ? err.message : "The run failed. Check the server log." }, { status: 500 });
}

/** Run data changed: drop cached reads now (route handlers can't call updateTag). */
export function refreshData() {
  revalidateTag(DATA_TAG, { expire: 0 });
}

"use client";

import { ErrorPanel } from "@/components/shared/error-panel";

/** Errors in any Radar Actions page (a Supabase outage, a bad stored row) stay inside the sidebar layout with a retry. */
export default function ActionsError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel error={error} reset={reset} />;
}

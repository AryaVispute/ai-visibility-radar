"use client";

import { CircleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shared body for error.tsx boundaries. */
export function ErrorPanel({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-lg border px-6 py-10">
      <CircleAlert aria-hidden className="size-5" strokeWidth={1.5} />
      <div className="space-y-1">
        <p className="font-medium">This page couldn&apos;t load its data</p>
        <p className="max-w-prose text-sm text-muted-foreground">
          {error.message || "Something went wrong."} If you just connected Supabase, check that the migration ran and the variables in .env.local are set.
        </p>
        {error.digest ? <p className="num text-xs text-muted-foreground">Reference {error.digest}</p> : null}
      </div>
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </div>
  );
}

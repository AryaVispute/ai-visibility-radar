"use client";

import { ErrorPanel } from "@/components/shared/error-panel";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto max-w-2xl px-5 py-16">
      <ErrorPanel error={error} reset={reset} />
    </main>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Radar } from "lucide-react";
import { useNotify } from "@/components/dashboard/notices-provider";
import { DisabledHint } from "@/components/dashboard/start-run-button";
import { Button } from "@/components/ui/button";

interface Progress {
  runId: string;
  status: "searching" | "fetching" | "pitching" | "done" | "error";
  pages: number;
  fetched: number;
  pitches: number;
  pitched: number;
}

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/actions/mention-gaps", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status}).`);
  return data;
}

/** Admin "Run": searches, then fetches pages and drafts pitches in ~50 s chunks. */
export function MentionGapsRunButton({ blocker }: { blocker: string | null }) {
  const router = useRouter();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);
  useEffect(() => {
    if (!busy) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const run = useCallback(async () => {
    setBusy(true);
    setProgress(null);
    try {
      const { runId, resumed } = await post<{ runId: string; resumed: boolean }>({ action: "start" });
      if (resumed) notify({ kind: "queued", title: "Resuming run", message: "An unfinished run was found; it continues where it stopped." });
      for (;;) {
        const p = await post<Progress>({ action: "process", runId });
        if (unmounted.current) return;
        setProgress(p);
        if (p.status === "done" || p.status === "error") break;
      }
      router.refresh();
      notify({ title: "Run finished", message: "The page now shows the new opportunities and drafts." });
    } catch (err) {
      notify({ kind: "error", title: "Run stopped", message: err instanceof Error ? err.message : "Request failed." });
    } finally {
      if (!unmounted.current) setBusy(false);
    }
  }, [notify, router]);

  const button = (
    <Button disabled={!!blocker || busy} onClick={run}>
      <Radar aria-hidden /> {busy ? (progress?.status === "pitching" ? "Drafting pitches…" : progress ? "Reading pages…" : "Searching…") : "Run"}
    </Button>
  );
  const label = progress
    ? progress.status === "pitching" || progress.status === "done"
      ? `${progress.pitched} of ${progress.pitches} drafts`
      : `${progress.fetched} of ${progress.pages} pages read`
    : "Searching Google (US), up to 20 searches…";

  return (
    <div className="flex flex-col items-end gap-2">
      {blocker ? <DisabledHint hint={blocker}>{button}</DisabledHint> : button}
      {busy ? (
        <div aria-live="polite" className="w-64 space-y-1 text-right text-xs text-muted-foreground">
          <p className="num text-foreground">{label}</p>
          <p>Keep this page open. Leaving pauses the run; it resumes where it stopped.</p>
        </div>
      ) : null}
    </div>
  );
}

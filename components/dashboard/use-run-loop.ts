"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNotify } from "@/components/dashboard/notices-provider";
import type { RunProgress } from "@/lib/runner";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status}).`);
  return data;
}

/**
 * Drives a run from the browser: calls the process endpoint chunk by chunk
 * until the run completes, stops, or stops making progress.
 */
export function useRunLoop() {
  const router = useRouter();
  const notify = useNotify();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const unmounted = useRef(false);

  useEffect(() => {
    unmounted.current = false;
    return () => {
      unmounted.current = true;
    };
  }, []);

  // Leaving the page pauses the run; warn first.
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [running]);

  const announce = useCallback(
    (p: RunProgress) => {
      if (p.runError) {
        notify({ kind: "error", title: "Run stopped", message: `${p.runError}. No further requests were sent.` });
        return;
      }
      if (p.status === "completed") {
        notify({ title: p.isDryRun ? "Dry run finished" : "Run finished", message: `${p.ok} answered, ${p.error} errors, ${p.skipped} skipped.` });
      }
      if (p.skipped > 0) {
        notify({ kind: "queued", title: `${p.skipped} task${p.skipped === 1 ? "" : "s"} skipped`, message: "A free daily limit was reached. Use Retry skipped tomorrow." });
      }
      if (p.error > 0) {
        notify({ kind: "error", title: `${p.error} task${p.error === 1 ? "" : "s"} failed`, message: "The reasons are shown on each answer card." });
      }
    },
    [notify],
  );

  const process = useCallback(
    async (runId: string, { resumeSkipped = false }: { resumeSkipped?: boolean } = {}) => {
      setRunning(true);
      let first = true;
      let lastDone = -1;
      let stalls = 0;
      try {
        for (;;) {
          const p = await post<RunProgress & { reset?: number }>(`/api/runs/${runId}/process`, { resumeSkipped: first && resumeSkipped });
          if (first && resumeSkipped) notify({ kind: "queued", title: "Retrying skipped tasks", message: `${p.reset ?? 0} task${p.reset === 1 ? "" : "s"} queued again.` });
          first = false;
          if (unmounted.current) return;
          setProgress(p);
          router.refresh();
          if (p.status !== "running" || p.remaining === 0) {
            announce(p);
            return;
          }
          stalls = p.done === lastDone ? stalls + 1 : 0;
          lastDone = p.done;
          if (stalls >= 2) {
            notify({ kind: "queued", title: "Run paused", message: "Providers are rate limiting. Continue the run in a few minutes." });
            return;
          }
        }
      } catch (err) {
        notify({ kind: "error", title: "Run interrupted", message: err instanceof Error ? err.message : "Request failed." });
      } finally {
        if (!unmounted.current) setRunning(false);
      }
    },
    [announce, notify, router],
  );

  const start = useCallback(
    async (dryRun: boolean): Promise<string | null> => {
      setRunning(true);
      setProgress(null);
      try {
        const p = await post<RunProgress>("/api/runs", { dryRun });
        setProgress(p);
        notify({ kind: "queued", title: dryRun ? "Dry run started" : "Run started", message: `${p.total} tasks. Keep this page open while it runs.` });
        router.refresh();
        await process(p.runId);
        return p.runId;
      } catch (err) {
        notify({ kind: "error", title: "Couldn't start the run", message: err instanceof Error ? err.message : "Request failed." });
        setRunning(false);
        return null;
      }
    },
    [notify, process, router],
  );

  return { running, progress, start, process };
}

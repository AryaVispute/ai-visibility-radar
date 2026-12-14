"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SearchCheck } from "lucide-react";
import { useNotify } from "@/components/dashboard/notices-provider";
import { DisabledHint } from "@/components/dashboard/start-run-button";
import { Button } from "@/components/ui/button";

interface Progress {
  auditId: string;
  status: "checking" | "done" | "error";
  total: number;
  checked: number;
}

async function post<T>(body: unknown): Promise<T> {
  const res = await fetch("/api/actions/index-audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status}).`);
  return data;
}

/** "Run audit": reads robots.txt and the sitemap, then checks the sample in ~50 s chunks. Admin only. */
export function RunAuditButton({ blocker }: { blocker: string | null }) {
  const router = useRouter();
  const notify = useNotify();
  const [phase, setPhase] = useState<"idle" | "reading" | "checking">("idle");
  const [progress, setProgress] = useState<Progress | null>(null);
  const unmounted = useRef(false);
  const busy = phase !== "idle";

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
    setPhase("reading");
    setProgress(null);
    try {
      const { auditId, resumed } = await post<{ auditId: string; resumed: boolean }>({ action: "start" });
      if (resumed) notify({ kind: "queued", title: "Resuming audit", message: "An unfinished audit was found; it continues where it stopped." });
      setPhase("checking");
      for (;;) {
        const p = await post<Progress>({ action: "process", auditId });
        if (unmounted.current) return;
        setProgress(p);
        if (p.status !== "checking") break;
      }
      router.refresh();
      notify({ title: "Audit finished", message: "The page now shows the new results." });
    } catch (err) {
      notify({ kind: "error", title: "Audit stopped", message: err instanceof Error ? err.message : "Request failed." });
    } finally {
      if (!unmounted.current) setPhase("idle");
    }
  }, [notify, router]);

  const button = (
    <Button disabled={!!blocker || busy} onClick={run}>
      <SearchCheck aria-hidden /> {phase === "reading" ? "Reading sitemaps…" : phase === "checking" ? "Checking pages…" : "Run audit"}
    </Button>
  );
  const ratio = progress?.total ? progress.checked / progress.total : 0;

  return (
    <div className="flex flex-col items-end gap-2">
      {blocker ? <DisabledHint hint={blocker}>{button}</DisabledHint> : button}
      {busy ? (
        <div aria-live="polite" className="w-64 space-y-1.5 text-right">
          <p className="text-xs text-muted-foreground">
            {progress ? (
              <>
                <span className="num text-foreground">{progress.checked}</span> of <span className="num">{progress.total}</span> pages, 1 per second
              </>
            ) : (
              "Reading robots.txt and sitemap files…"
            )}
          </p>
          <div role="progressbar" aria-label="Pages checked" aria-valuemin={0} aria-valuemax={progress?.total ?? 0} aria-valuenow={progress?.checked ?? 0} className="h-1.5 overflow-hidden rounded-full border">
            <div className="h-full bg-foreground motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">Keep this page open. Leaving pauses the audit; it resumes where it stopped.</p>
        </div>
      ) : null}
    </div>
  );
}

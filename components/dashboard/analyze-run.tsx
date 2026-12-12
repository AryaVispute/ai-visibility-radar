"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lightbulb, ScanSearch } from "lucide-react";
import { useNotify } from "@/components/dashboard/notices-provider";
import { DisabledHint, type RunBlocker } from "@/components/dashboard/start-run-button";
import { Button } from "@/components/ui/button";
import type { AnalysisProgress } from "@/lib/analysis/analyze";
import type { InsightSummary } from "@/lib/insights";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Request failed (HTTP ${res.status}).`);
  return data;
}

interface AnalyzeRunProps {
  runId: string;
  blocker: RunBlocker;
  /** Answers with text in the run. */
  total: number;
  done: number;
  pending: number;
  insightCount: number;
  /** Answers are still being collected. */
  collecting: boolean;
}

interface Totals {
  mentions: number;
  rejected: number;
  newBrands: string[];
}

/** "Analyze run": analysis chunk by chunk with a progress bar, then insights. */
export function AnalyzeRun({ runId, blocker, total, done, pending, insightCount, collecting }: AnalyzeRunProps) {
  const router = useRouter();
  const notify = useNotify();
  const [phase, setPhase] = useState<"idle" | "analyze" | "insights">("idle");
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [totals, setTotals] = useState<Totals>({ mentions: 0, rejected: 0, newBrands: [] });
  const [insights, setInsights] = useState<InsightSummary | null>(null);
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

  const runInsights = useCallback(async () => {
    setPhase("insights");
    try {
      const s = await post<InsightSummary>(`/api/runs/${runId}/analyze`, { phase: "insights" });
      if (unmounted.current) return;
      setInsights(s);
      router.refresh();
      notify({ title: "Insights generated", message: `${s.ruleCards} rule-based cards, ${s.ideasKept} free-model ideas kept, ${s.ideasDropped} dropped.` });
    } catch (err) {
      notify({ kind: "error", title: "Couldn't generate insights", message: err instanceof Error ? err.message : "Request failed." });
    } finally {
      if (!unmounted.current) setPhase("idle");
    }
  }, [notify, router, runId]);

  const analyze = useCallback(async () => {
    setPhase("analyze");
    setInsights(null);
    let stalls = 0;
    try {
      for (;;) {
        const p = await post<AnalysisProgress>(`/api/runs/${runId}/analyze`, { phase: "analyze" });
        if (unmounted.current) return;
        setProgress(p);
        setTotals((t) => ({ mentions: t.mentions + p.mentionsFound, rejected: t.rejected + p.rejectedClaims, newBrands: [...t.newBrands, ...p.newBrands] }));
        router.refresh();
        if (p.pending + p.error === 0) break;
        if (p.stoppedReason?.startsWith("Free daily limits")) {
          notify({ kind: "queued", title: "Analysis paused", message: `${p.pending} answers stay pending until the free limits reset.` });
          return;
        }
        stalls = p.analyzedNow === 0 ? stalls + 1 : 0;
        if (stalls >= 2) {
          notify({ kind: "queued", title: "Analysis paused", message: p.error > 0 ? `${p.error} answers failed to classify. Try again later.` : "Providers are rate limiting. Try again in a few minutes." });
          return;
        }
      }
      notify({ title: "Run analyzed", message: "Now generating insights." });
    } catch (err) {
      notify({ kind: "error", title: "Analysis interrupted", message: err instanceof Error ? err.message : "Request failed." });
      return;
    } finally {
      if (!unmounted.current) setPhase("idle");
    }
    await runInsights();
  }, [notify, router, runId, runInsights]);

  if (collecting || total === 0) return null;
  const shownDone = progress?.done ?? done;
  const shownTotal = progress?.total ?? total;
  const remaining = progress ? progress.pending + progress.error : pending;

  const controls = (
    <div className="flex flex-wrap gap-2">
      {remaining > 0 ? (
        <Button disabled={!!blocker || busy} onClick={analyze}>
          <ScanSearch aria-hidden /> {phase === "analyze" ? "Analyzing…" : shownDone > 0 ? "Continue analysis" : "Analyze run"}
        </Button>
      ) : (
        <Button variant="outline" disabled={!!blocker || busy} onClick={runInsights}>
          <Lightbulb aria-hidden /> {phase === "insights" ? "Generating insights…" : insightCount > 0 ? "Regenerate insights" : "Generate insights"}
        </Button>
      )}
    </div>
  );

  const ratio = shownTotal ? shownDone / shownTotal : 0;
  return (
    <div className="space-y-4">
      {blocker ? <DisabledHint hint={blocker}>{controls}</DisabledHint> : controls}
      {busy || progress || insights ? (
        <section aria-live="polite" className="space-y-3 rounded-lg border p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">
              {phase === "analyze" ? "Analyzing answers" : phase === "insights" ? "Generating insights" : remaining > 0 ? "Analysis paused" : "Analysis finished"}
            </h2>
            <p className="num text-sm">
              {shownDone} of {shownTotal} answers
            </p>
          </div>
          <div role="progressbar" aria-label="Answers analyzed" aria-valuemin={0} aria-valuemax={shownTotal} aria-valuenow={shownDone} className="h-2 overflow-hidden rounded-full border">
            <div className="h-full bg-foreground motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
          {progress ? (
            <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {(
                [
                  ["Mentions found", totals.mentions],
                  ["LLM claims rejected", totals.rejected],
                  ["New brands", totals.newBrands.length],
                  ["Truncated", progress.truncatedAnalyzed],
                  ["Failed", progress.error],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex gap-2">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="num">{value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {progress?.calls.length ? (
            <p className="text-sm text-muted-foreground">
              Free calls used today:{" "}
              {progress.calls.map((c, i) => (
                <span key={c.model}>
                  {i > 0 ? ", " : ""}
                  {c.model} <span className="num text-foreground">{c.used}</span>/<span className="num">{c.limit ?? "–"}</span>
                </span>
              ))}
            </p>
          ) : null}
          {insights ? (
            <p className="text-sm">
              Insights: <span className="num">{insights.ruleCards}</span> rule-based cards, <span className="num">{insights.ideasKept}</span> free-model ideas kept,{" "}
              <span className="num">{insights.ideasDropped}</span> dropped for unverifiable evidence, <span className="num">{insights.ideasSkipped}</span> skipped.
            </p>
          ) : null}
          {busy ? <p className="text-sm text-muted-foreground">Keep this page open. Leaving pauses the analysis; it resumes where it stopped.</p> : null}
        </section>
      ) : null}
    </div>
  );
}

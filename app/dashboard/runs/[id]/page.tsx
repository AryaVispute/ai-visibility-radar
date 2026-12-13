import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { ManualResponseDialog } from "@/components/dashboard/manual-response-dialog";
import { PageHeader } from "@/components/dashboard/page-header";
import { PromptPicker } from "@/components/dashboard/prompt-picker";
import { PendingCard, ResponseCard } from "@/components/dashboard/response-card";
import { AnalyzeRun } from "@/components/dashboard/analyze-run";
import { RunActions } from "@/components/dashboard/run-actions";
import { CategoryTag } from "@/components/shared/category-tag";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusLabel } from "@/components/shared/status-label";
import { runBlocker } from "@/lib/admin";
import { getModels, getPrompts, getRunDetail } from "@/lib/data";
import { formatDate, formatDuration, formatUsd, pct } from "@/lib/format";
import { OWN_BRAND } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Run detail" };

export default async function RunDetailPage({ params, searchParams }: PageProps<"/dashboard/runs/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [detail, allModels, allPrompts, blocker] = await Promise.all([getRunDetail(id), getModels(), getPrompts(), runBlocker()]);
  if (!detail) notFound();

  const { run, prompts, models, responses } = detail;
  const requested = Array.isArray(sp.prompt) ? sp.prompt[0] : sp.prompt;
  const selected = prompts.find((p) => p.id === requested) ?? prompts[0];

  // Task bookkeeping: API pairs fixed at creation; manual answers are extra.
  const apiModels = models.filter((m) => run.modelIds.includes(m.id));
  const answered = new Set(responses.filter((r) => r.source === "api").map((r) => `${r.promptId}:${r.modelId}`));
  const runPrompts = prompts.filter((p) => run.promptIds.includes(p.id));
  const remaining = runPrompts.reduce((n, p) => n + apiModels.filter((m) => !answered.has(`${p.id}:${m.id}`)).length, 0);

  const answersFor = (promptId: string) => responses.filter((r) => r.promptId === promptId && r.status === "ok");
  const ownCount = (promptId: string) => answersFor(promptId).filter((r) => r.mentions.some((m) => m.brand === OWN_BRAND)).length;

  const manualModels = allModels.filter((m) => m.provider === "manual" && m.active);
  const canAddManual = !blocker && manualModels.length > 0;
  // The run's prompts first, then the rest of the bank.
  const manualPrompts = [...runPrompts, ...allPrompts.filter((p) => !run.promptIds.includes(p.id))];

  const facts = [
    { label: "Tasks done", value: `${run.doneTasks}/${run.totalTasks}` },
    { label: "Answered", value: String(run.okCount) },
    // Counts that are zero are left out rather than shown as "0".
    ...(run.truncatedCount > 0 ? [{ label: "Truncated", value: String(run.truncatedCount) }] : []),
    ...(run.errorCount > 0 ? [{ label: "Errors", value: String(run.errorCount) }] : []),
    ...(run.skippedCount > 0 ? [{ label: "Skipped", value: String(run.skippedCount) }] : []),
    ...(run.manualCount > 0 ? [{ label: "Manual answers", value: String(run.manualCount) }] : []),
    ...(run.analysisDone > 0 ? [{ label: "Analyzed", value: `${run.analysisDone}/${run.analysisDone + run.analysisPending}` }] : []),
    ...(run.analyzed && run.ownShare !== null ? [{ label: "AeroLeads share", value: pct(run.ownShare) }] : []),
    { label: "Duration", value: formatDuration(run.startedAt, run.finishedAt) },
    { label: "Cost", value: formatUsd(run.costEstimate) },
  ];

  return (
    <div className="space-y-8">
      <Link href="/dashboard/runs" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft aria-hidden className="size-4" /> All runs
      </Link>
      <PageHeader
        title={`Run ${run.number}, ${formatDate(run.startedAt)}`}
        description="Every answer from this run, sent exactly as written. Brand names are underlined; AeroLeads in bold."
        actions={
          canAddManual ? (
            <ManualResponseDialog
              runId={run.id}
              manualModels={manualModels.map(({ id, displayName }) => ({ id, displayName }))}
              prompts={manualPrompts.map(({ id, text }) => ({ id, text }))}
              defaultPromptId={selected?.id}
              taken={responses.filter((r) => r.source === "manual").map((r) => `${r.modelId}:${r.promptId}`)}
            />
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <StatusLabel status={run.status} />
        {run.isDryRun ? <span className="rounded-sm border px-1.5 py-0.5 text-xs">Dry run, left out of dashboard metrics</span> : null}
        {run.isPilot ? (
          <span className="rounded-sm border border-dashed border-foreground px-1.5 py-0.5 text-xs">{run.label ?? "Pilot run"}, left out of headline metrics</span>
        ) : null}
        {run.error ? <span className="font-medium">Stopped: {run.error}</span> : null}
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4 xl:grid-cols-8">
        {facts.map((f) => (
          <div key={f.label} className="bg-background p-4">
            <dt className="text-xs text-muted-foreground">{f.label}</dt>
            <dd className="num mt-1 text-xl font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>

      {/* Run and analysis controls are for admins only; visitors don't see disabled buttons. */}
      {blocker ? null : (
        <>
          <RunActions runId={run.id} blocker={blocker} remaining={remaining} skipped={run.skippedCount} stopped={!!run.error} />
          <AnalyzeRun
            runId={run.id}
            blocker={blocker}
            total={run.analysisDone + run.analysisPending}
            done={run.analysisDone}
            pending={run.analysisPending}
            insightCount={run.insightCount}
            collecting={run.status === "running" && remaining > 0}
          />
        </>
      )}

      {!selected ? (
        <EmptyState title="No answers yet" description="This run hasn't asked any prompts. Continue the run to start collecting answers." />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <nav aria-label="Prompts in this run" className="hidden lg:block">
            <ol className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-px overflow-y-auto rounded-lg border p-1.5">
              {prompts.map((p, i) => {
                const active = p.id === selected.id;
                const count = run.analyzed ? ownCount(p.id) : answersFor(p.id).length;
                const of = run.analyzed ? answersFor(p.id).length : models.length;
                return (
                  <li key={p.id}>
                    <Link
                      href={`/dashboard/runs/${run.id}?prompt=${p.id}`}
                      scroll={false}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "grid grid-cols-[1.5rem_1fr_auto] gap-2 rounded-md px-2 py-2 text-[13px] leading-snug transition-colors",
                        active ? "bg-foreground text-background" : "hover:bg-hover",
                      )}
                    >
                      <span className={cn("num", active ? "text-background/70" : "text-muted-foreground")}>{i + 1}</span>
                      <span className="line-clamp-2">
                        {p.text}
                        {answersFor(p.id).some((r) => r.truncated) ? <span className="sr-only"> (has a truncated answer)</span> : null}
                      </span>
                      <span className="num" title={run.analyzed ? `AeroLeads in ${count} of ${of} answers` : `${count} answers so far`}>
                        {count}/{of}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="min-w-0 space-y-5">
            <PromptPicker runId={run.id} prompts={prompts} selectedId={selected.id} />
            <div className="space-y-2">
              <CategoryTag category={selected.category} />
              <h2 className="max-w-[60ch] text-xl font-semibold leading-snug tracking-tight">{selected.text}</h2>
              <p className="text-sm text-muted-foreground">
                {run.analyzed ? (
                  <>
                    AeroLeads appears in <span className="num text-foreground">{ownCount(selected.id)}</span> of{" "}
                    <span className="num text-foreground">{answersFor(selected.id).length}</span> answers.
                  </>
                ) : (
                  <>
                    <span className="num text-foreground">{answersFor(selected.id).length}</span> answers collected{run.isDryRun ? " in this test run" : ""}.
                  </>
                )}
              </p>
            </div>
            {models.map((model) => {
              const response = responses.find((r) => r.promptId === selected.id && r.modelId === model.id);
              if (response) return <ResponseCard key={model.id} response={response} model={model} analyzed={run.analyzed} />;
              // API models in this run that haven't answered yet; manual models only show once pasted.
              return run.modelIds.includes(model.id) && run.promptIds.includes(selected.id) ? <PendingCard key={model.id} model={model} /> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { PromptPicker } from "@/components/dashboard/prompt-picker";
import { ResponseCard } from "@/components/dashboard/response-card";
import { StartRunButton } from "@/components/dashboard/start-run-button";
import { CategoryTag } from "@/components/shared/category-tag";
import { EmptyState } from "@/components/shared/empty-state";
import { getRunDetail } from "@/lib/data";
import { formatDate, formatDuration, formatUsd, pct } from "@/lib/format";
import { OWN_BRAND } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Run detail" };

export default async function RunDetailPage({ params, searchParams }: PageProps<"/dashboard/runs/[id]">) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const detail = await getRunDetail(id);
  if (!detail) notFound();

  const { run, prompts, models, responses } = detail;
  const requested = Array.isArray(sp.prompt) ? sp.prompt[0] : sp.prompt;
  const selected = prompts.find((p) => p.id === requested) ?? prompts[0];
  const ownCount = (promptId: string) =>
    responses.filter((r) => r.promptId === promptId && r.mentions.some((m) => m.brand === OWN_BRAND)).length;

  const facts = [
    { label: "Answers", value: String(run.responseCount) },
    { label: "Prompts", value: String(run.promptCount) },
    { label: "Models", value: String(run.modelCount) },
    { label: "AeroLeads share", value: pct(run.ownShare) },
    { label: "Mentions verified", value: pct(run.verifiedRate, 0) },
    { label: "Duration", value: formatDuration(run.startedAt, run.finishedAt) },
    { label: "Est. cost", value: formatUsd(run.costEstimate) },
  ];

  return (
    <div className="space-y-8">
      <Link href="/dashboard/runs" className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft aria-hidden className="size-4" /> All runs
      </Link>
      <PageHeader title={`Run ${run.number}, ${formatDate(run.startedAt)}`} description="Every answer from this run, with brand mentions underlined. AeroLeads is underlined in bold." actions={<StartRunButton />} />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4 xl:grid-cols-7">
        {facts.map((f) => (
          <div key={f.label} className="bg-background p-4">
            <dt className="text-xs text-muted-foreground">{f.label}</dt>
            <dd className="num mt-1 text-xl font-medium">{f.value}</dd>
          </div>
        ))}
      </dl>

      {!selected ? (
        <EmptyState title="This run has no answers" description="It may have failed before any model responded." />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
          <nav aria-label="Prompts in this run" className="hidden lg:block">
            <ol className="sticky top-20 max-h-[calc(100vh-6rem)] space-y-px overflow-y-auto rounded-lg border p-1.5">
              {prompts.map((p, i) => {
                const active = p.id === selected.id;
                const count = ownCount(p.id);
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
                      <span className="line-clamp-2">{p.text}</span>
                      <span className="num" title={`AeroLeads in ${count} of ${models.length} answers`}>
                        {count}/{models.length}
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
                AeroLeads appears in <span className="num text-foreground">{ownCount(selected.id)}</span> of{" "}
                <span className="num text-foreground">{models.length}</span> answers.
              </p>
            </div>
            {models.map((model) => {
              const response = responses.find((r) => r.promptId === selected.id && r.modelId === model.id);
              return response ? <ResponseCard key={model.id} response={response} model={model} /> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

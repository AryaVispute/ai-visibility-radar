"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDate, modelName } from "@/lib/format";
import type { Model, Run } from "@/lib/types";
import { cn } from "@/lib/utils";

const ALL = "all";

interface FiltersProps {
  basePath: string;
  runs: Run[];
  models: Model[];
  selectedRunId: string;
  selectedModelId: string | null;
  /** Hide the model selector on views that always show every model. */
  showModel?: boolean;
}

/** Run + model selectors. State lives in the URL so views are shareable. */
export function Filters({ basePath, runs, models, selectedRunId, selectedModelId, showModel = true }: FiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(next: { run?: string; model?: string | null }) {
    const params = new URLSearchParams();
    const run = next.run ?? selectedRunId;
    const model = next.model === undefined ? selectedModelId : next.model;
    if (run !== runs[0]?.id) params.set("run", run);
    if (model) params.set("model", model);
    const qs = params.toString();
    startTransition(() => router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false }));
  }

  return (
    <div className={cn("flex flex-wrap items-end gap-3 transition-opacity", pending && "opacity-60")} aria-busy={pending}>
      <div className="grid gap-1.5">
        <Label htmlFor="filter-run" className="text-xs font-normal text-muted-foreground">Run</Label>
        <Select value={selectedRunId} onValueChange={(run) => update({ run })}>
          <SelectTrigger id="filter-run" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {runs.map((r, i) => (
              <SelectItem key={r.id} value={r.id}>
                {formatDate(r.startedAt)}
                {i === 0 ? " (latest)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {showModel ? (
        <div className="grid gap-1.5">
          <Label htmlFor="filter-model" className="text-xs font-normal text-muted-foreground">Model</Label>
          <Select value={selectedModelId ?? ALL} onValueChange={(v) => update({ model: v === ALL ? null : v })}>
            <SelectTrigger id="filter-model" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All models</SelectItem>
              {models.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {modelName(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
  /** The run shown without ?run= (latest non-pilot). */
  defaultRunId?: string;
  /** Hide the model selector on views that always show every model. */
  showModel?: boolean;
  /** Manual samples (pasted from free web apps) are counted. */
  includeManual?: boolean;
  /** The run has manual samples; without them the toggle is disabled. */
  hasManual?: boolean;
  showManual?: boolean;
}

/** Run + model selectors. State lives in the URL so views are shareable. */
export function Filters({
  basePath,
  runs,
  models,
  selectedRunId,
  selectedModelId,
  defaultRunId,
  showModel = true,
  includeManual = false,
  hasManual = false,
  showManual = true,
}: FiltersProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(next: { run?: string; model?: string | null; manual?: boolean }) {
    const params = new URLSearchParams();
    const run = next.run ?? selectedRunId;
    const manual = next.manual ?? includeManual;
    let model = next.model === undefined ? selectedModelId : next.model;
    // Turning manual samples off also clears a manual model filter.
    if (!manual && models.find((m) => m.id === model)?.provider === "manual") model = null;
    if (run !== (defaultRunId ?? runs[0]?.id)) params.set("run", run);
    if (model) params.set("model", model);
    if (manual) params.set("manual", "1");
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
                {r.isPilot ? ` (${r.label ?? "pilot"})` : i === 0 ? " (latest)" : ""}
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
      {showManual ? (
        <div className="flex h-9 items-center gap-2" title={hasManual ? undefined : "This run has no manual samples"}>
          <Switch id="filter-manual" checked={includeManual} disabled={!hasManual} onCheckedChange={(manual) => update({ manual })} />
          <Label htmlFor="filter-manual" className="text-sm font-normal">
            Include manual samples
          </Label>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Prompt } from "@/lib/types";

/** Compact prompt selector for small screens. */
export function PromptPicker({ runId, prompts, selectedId }: { runId: string; prompts: Prompt[]; selectedId: string }) {
  const router = useRouter();
  return (
    <div className="grid gap-1.5 lg:hidden">
      <Label htmlFor="prompt-picker" className="text-xs font-normal text-muted-foreground">Prompt</Label>
      <Select value={selectedId} onValueChange={(id) => router.push(`/dashboard/runs/${runId}?prompt=${id}`, { scroll: false })}>
        <SelectTrigger id="prompt-picker" className="h-auto w-full whitespace-normal py-2 text-left [&>span]:line-clamp-2">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-w-[calc(100vw-2rem)]">
          {prompts.map((p, i) => (
            <SelectItem key={p.id} value={p.id} className="whitespace-normal">
              {i + 1}. {p.text}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

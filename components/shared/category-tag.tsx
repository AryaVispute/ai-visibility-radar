import type { PromptCategory } from "@/lib/types";
import { capitalize } from "@/lib/format";

export function CategoryTag({ category }: { category: PromptCategory }) {
  return (
    <span className="inline-flex h-5 items-center rounded-sm border px-1.5 text-xs text-muted-foreground">{capitalize(category)}</span>
  );
}

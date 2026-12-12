import { Radar } from "lucide-react";
import { EmptyState } from "./empty-state";

/** Shown wherever run data would appear before the first run exists. */
export function NoRunsYet({ className }: { className?: string }) {
  return (
    <EmptyState
      icon={Radar}
      title="No runs yet"
      description="The first run will appear here. Each run asks every active prompt to every model, then extracts the brands they recommend."
      className={className}
    />
  );
}

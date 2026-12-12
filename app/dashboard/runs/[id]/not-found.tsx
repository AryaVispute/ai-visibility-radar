import Link from "next/link";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export default function RunNotFound() {
  return (
    <EmptyState
      title="Run not found"
      description="This run doesn't exist or was removed. Pick one from the run history."
      action={
        <Button asChild variant="outline">
          <Link href="/dashboard/runs">See all runs</Link>
        </Button>
      }
    />
  );
}

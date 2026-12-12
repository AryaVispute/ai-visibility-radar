import { HeaderSkeleton, LoadingLabel, PanelSkeleton } from "@/components/dashboard/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading run" />
      <Skeleton className="h-4 w-20" />
      <HeaderSkeleton />
      <Skeleton className="h-20 w-full" />
      <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
        <Skeleton className="hidden h-[480px] lg:block" />
        <div className="space-y-5">
          <PanelSkeleton height={200} />
          <PanelSkeleton height={200} />
        </div>
      </div>
    </div>
  );
}

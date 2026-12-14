import { HeaderSkeleton, LoadingLabel, PanelSkeleton, TableSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading index health" />
      <HeaderSkeleton />
      <PanelSkeleton height={220} />
      <TableSkeleton rows={6} />
    </div>
  );
}

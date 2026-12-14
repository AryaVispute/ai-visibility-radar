import { HeaderSkeleton, LoadingLabel, PanelSkeleton, TableSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading community threads" />
      <HeaderSkeleton />
      <PanelSkeleton height={200} />
      <TableSkeleton rows={8} />
    </div>
  );
}

import { HeaderSkeleton, LoadingLabel, PanelSkeleton, TableSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading insights" />
      <HeaderSkeleton />
      <PanelSkeleton height={320} />
      <TableSkeleton rows={5} />
    </div>
  );
}

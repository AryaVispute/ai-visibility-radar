import { HeaderSkeleton, LoadingLabel, TableSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading runs" />
      <HeaderSkeleton />
      <TableSkeleton rows={4} />
    </div>
  );
}

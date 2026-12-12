import { HeaderSkeleton, LoadingLabel, TableSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading prompts" />
      <HeaderSkeleton />
      <TableSkeleton rows={10} />
    </div>
  );
}

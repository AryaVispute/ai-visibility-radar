import { HeaderSkeleton, LoadingLabel, PanelSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading radar actions" />
      <HeaderSkeleton />
      <PanelSkeleton height={320} />
    </div>
  );
}

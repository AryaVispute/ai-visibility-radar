import { HeaderSkeleton, LoadingLabel, PanelSkeleton } from "@/components/dashboard/skeletons";

export default function Loading() {
  return (
    <div className="space-y-8">
      <LoadingLabel label="Loading the review sample" />
      <HeaderSkeleton />
      <PanelSkeleton height={140} />
      <PanelSkeleton height={420} />
    </div>
  );
}

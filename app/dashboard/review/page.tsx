import type { Metadata } from "next";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { ReviewCard } from "@/components/dashboard/review-card";
import { ReviewStatsStrip } from "@/components/dashboard/review-stats";
import { DemoBadge } from "@/components/shared/demo-badge";
import { EmptyState } from "@/components/shared/empty-state";
import { NoRunsYet } from "@/components/shared/no-runs";
import { Button } from "@/components/ui/button";
import { isAdmin } from "@/lib/admin";
import { isDemoData } from "@/lib/config";
import { getReview } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { REVIEW_SAMPLE_SIZE } from "@/lib/review";

export const metadata: Metadata = { title: "Review" };

const DESCRIPTION = `Check the extraction by hand on ${REVIEW_SAMPLE_SIZE} answers picked at random (the same ${REVIEW_SAMPLE_SIZE} every time for a run). Mark each extracted brand, and add any tracked brand it missed.`;

export default async function ReviewPage({ searchParams }: PageProps<"/dashboard/review">) {
  const sp = await searchParams;
  if (!(await isAdmin())) {
    return (
      <div className="space-y-8">
        <PageHeader title="Review" description={DESCRIPTION} />
        <EmptyState
          icon={LockKeyhole}
          title="Admins only"
          description="Reviewing changes the accuracy figures in the public report, so it needs the admin password."
          action={
            <Button asChild>
              <Link href="/admin">Sign in as admin</Link>
            </Button>
          }
        />
      </div>
    );
  }
  const runId = Array.isArray(sp.run) ? sp.run[0] : sp.run;
  const review = await getReview(runId);
  if (!review) {
    return (
      <div className="space-y-8">
        <PageHeader title="Review" description={DESCRIPTION} />
        <NoRunsYet />
      </div>
    );
  }
  const readOnly = isDemoData();

  return (
    <div className="space-y-8">
      <PageHeader title="Review" description={`${DESCRIPTION} Run of ${formatDate(review.run.startedAt)}.`} actions={<DemoBadge />} />
      <ReviewStatsStrip stats={review.stats} />
      {readOnly ? <p className="text-sm text-muted-foreground">Demo data: verdicts can&apos;t be saved. Set DATA_SOURCE=supabase to review real answers.</p> : null}
      {review.items.length === 0 ? (
        <EmptyState title="Nothing to review yet" description="Analyze this run first. The sample is drawn from analyzed answers." />
      ) : (
        <ol className="space-y-6">
          {review.items.map((item, i) => (
            <li key={item.response.id}>
              <ReviewCard item={item} index={i + 1} total={review.items.length} readOnly={readOnly} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

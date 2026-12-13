import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { StartRunControls } from "@/components/dashboard/start-run-button";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusLabel } from "@/components/shared/status-label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { runBlocker } from "@/lib/admin";
import { getRuns } from "@/lib/data";
import { formatDate, formatDuration, formatTime, formatUsd, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Runs" };

function Count({ value }: { value: number }) {
  return <span className={value === 0 ? "text-muted-foreground" : undefined}>{value}</span>;
}

export default async function RunsPage() {
  const [runs, blocker] = await Promise.all([getRuns(), runBlocker()]);
  return (
    <div className="space-y-8">
      <PageHeader
        title="Runs"
        description="Each run asks every active prompt to every free model, exactly as written, with no system prompt."
      />
      {blocker ? null : <StartRunControls blocker={blocker} />}
      {runs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No runs yet"
          description="Start with a dry run: 2 prompts to 2 models, to check every provider answers. Then run the full prompt bank."
        />
      ) : (
        <div className="rounded-lg border">
          <Table className="min-w-[880px]">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Run</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Tasks</TableHead>
                <TableHead className="text-right">Answered</TableHead>
                <TableHead className="text-right">Errors</TableHead>
                <TableHead className="text-right">Skipped</TableHead>
                <TableHead className="text-right">Manual</TableHead>
                <TableHead className="text-right">AeroLeads share</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="pr-4 text-right">Cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id} className="group relative">
                  <TableCell className="py-3 pl-4">
                    <Link href={`/dashboard/runs/${run.id}`} className="font-medium underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                      Run {run.number}, {formatDate(run.startedAt)}
                    </Link>
                    <p className="flex gap-2 text-xs text-muted-foreground">
                      <span className="num">{formatTime(run.startedAt)}</span>
                      {run.isDryRun ? <span className="rounded-sm border px-1">Dry run</span> : null}
                      {run.isPilot ? <span className="rounded-sm border border-dashed border-foreground px-1">Pilot</span> : null}
                    </p>
                  </TableCell>
                  <TableCell>
                    <StatusLabel status={run.status} />
                  </TableCell>
                  <TableCell className="num text-right">
                    {run.doneTasks}/{run.totalTasks}
                  </TableCell>
                  <TableCell className="num text-right">
                    <Count value={run.okCount} />
                  </TableCell>
                  <TableCell className="num text-right">
                    <Count value={run.errorCount} />
                  </TableCell>
                  <TableCell className="num text-right">
                    <Count value={run.skippedCount} />
                  </TableCell>
                  <TableCell className="num text-right">
                    <Count value={run.manualCount} />
                  </TableCell>
                  <TableCell className="num text-right font-medium">
                    {run.ownShare !== null ? (
                      pct(run.ownShare)
                    ) : (
                      <span className="font-sans text-xs font-normal text-muted-foreground">{run.isDryRun ? "Test run" : "Scoring"}</span>
                    )}
                  </TableCell>
                  <TableCell className="num">{formatDuration(run.startedAt, run.finishedAt)}</TableCell>
                  <TableCell className="num pr-4 text-right">{formatUsd(run.costEstimate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

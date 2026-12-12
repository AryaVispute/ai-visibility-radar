import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { PageHeader } from "@/components/dashboard/page-header";
import { StartRunButton } from "@/components/dashboard/start-run-button";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusLabel } from "@/components/shared/status-label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getRuns } from "@/lib/data";
import { formatDate, formatDuration, formatTime, formatUsd, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Runs" };

export default async function RunsPage() {
  const runs = await getRuns();
  return (
    <div className="space-y-8">
      <PageHeader
        title="Runs"
        description="Each run asks every active prompt to every model, then extracts and verifies brand mentions."
        actions={<StartRunButton />}
      />
      {runs.length === 0 ? (
        <EmptyState icon={History} title="No runs yet" description="Runs will appear here once the backend can query models. Add prompts first so the first run has questions to ask." />
      ) : (
        <div className="rounded-lg border">
          <Table className="min-w-[760px]">
            <TableHeader>
              <TableRow>
                <TableHead className="pl-4">Run</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead className="text-right">Answers</TableHead>
                <TableHead className="text-right">AeroLeads share</TableHead>
                <TableHead className="text-right">Verified</TableHead>
                <TableHead className="pr-4 text-right">Est. cost</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {runs.map((run) => (
                <TableRow key={run.id} className="group relative">
                  <TableCell className="py-3 pl-4">
                    <Link href={`/dashboard/runs/${run.id}`} className="font-medium underline-offset-4 after:absolute after:inset-0 group-hover:underline">
                      Run {run.number}, {formatDate(run.startedAt)}
                    </Link>
                    <p className="num text-xs text-muted-foreground">{formatTime(run.startedAt)}</p>
                  </TableCell>
                  <TableCell>
                    <StatusLabel status={run.status} />
                  </TableCell>
                  <TableCell className="num">{formatDuration(run.startedAt, run.finishedAt)}</TableCell>
                  <TableCell className="num text-right">{run.responseCount}</TableCell>
                  <TableCell className="num text-right font-medium">{pct(run.ownShare)}</TableCell>
                  <TableCell className="num text-right">{pct(run.verifiedRate, 0)}</TableCell>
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

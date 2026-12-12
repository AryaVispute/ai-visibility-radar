import Link from "next/link";
import { Flag } from "lucide-react";
import type { DomainStat, SourceKind } from "@/lib/data";

const KIND_LABEL: Record<SourceKind, string> = {
  listicle: "Listicle",
  "review-directory": "Review directory",
  community: "Community",
  vendor: "Vendor site",
  other: "Other",
};

function ListsStatus({ value, kind }: { value: boolean | null; kind: SourceKind }) {
  if (value === null) return <span className="text-muted-foreground">{kind === "vendor" ? "n/a" : "Not checked"}</span>;
  return value ? <span>Lists AeroLeads</span> : <span className="font-semibold">Missing AeroLeads</span>;
}

/** Most-cited domains. Listicles and review directories are flagged as outreach targets. */
export function DomainTable({ domains, runId }: { domains: DomainStat[]; runId: string }) {
  const max = Math.max(...domains.map((d) => d.citations), 1);
  return (
    <ol className="divide-y border-y">
      {domains.map((d) => (
        <li key={d.domain}>
          <details className="group">
            <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 py-3 hover:bg-hover md:grid-cols-[minmax(0,14rem)_1fr_9rem_8rem] md:px-2 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2 font-medium">
                <span aria-hidden className="inline-block w-3 text-muted-foreground transition-transform group-open:rotate-90">›</span>
                {d.domain}
              </span>
              <span className="num text-right md:order-last">{d.citations}</span>
              <span className="col-span-2 flex items-center gap-3 md:col-span-1" aria-hidden>
                <span className="h-1.5 flex-1 rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-foreground" style={{ width: `${(d.citations / max) * 100}%` }} />
                </span>
              </span>
              <span className="col-span-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground md:col-span-1">
                {KIND_LABEL[d.kind]}
                {d.outreachTarget ? (
                  <span className="inline-flex h-5 items-center gap-1 rounded-sm border border-foreground px-1.5 text-xs font-medium text-foreground">
                    <Flag aria-hidden className="size-3" /> Outreach
                  </span>
                ) : null}
              </span>
            </summary>
            <ul className="space-y-3 pb-4 pl-5 md:px-7">
              {d.pages.map((p) => (
                <li key={p.url} className="grid gap-1 text-sm md:grid-cols-[1fr_auto] md:gap-6">
                  <div className="min-w-0">
                    <a href={p.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                      {p.title}
                    </a>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Cited in answers to <span className="num">{p.prompts.length}</span> {p.prompts.length === 1 ? "prompt" : "prompts"}:
                    </p>
                    <ul className="mt-1 space-y-0.5 text-xs">
                      {p.prompts.slice(0, 3).map((pr) => (
                        <li key={pr.id} className="truncate">
                          <Link href={`/dashboard/runs/${runId}?prompt=${pr.id}`} className="text-muted-foreground underline underline-offset-2 hover:text-foreground">
                            {pr.text}
                          </Link>
                        </li>
                      ))}
                      {p.prompts.length > 3 ? <li className="text-muted-foreground">and {p.prompts.length - 3} more</li> : null}
                    </ul>
                  </div>
                  <div className="flex gap-4 text-xs md:justify-end">
                    <ListsStatus value={p.listsAeroLeads} kind={d.kind} />
                    <span className="num text-muted-foreground">{p.citations}×</span>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        </li>
      ))}
    </ol>
  );
}

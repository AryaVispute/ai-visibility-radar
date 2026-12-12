import Link from "next/link";
import type { Recommendation, RecommendationKind } from "@/lib/data";
import { domainOf } from "@/lib/metrics";

const KIND_LABEL: Record<RecommendationKind, string> = {
  outreach: "Outreach",
  "comparison-page": "Comparison page",
  "alternatives-page": "Alternatives page",
  guide: "Guide",
  listing: "Reviews",
};

/** One action per gap prompt, each linked to the evidence it came from. */
export function RecommendationList({ items, linkEvidence = true }: { items: Recommendation[]; linkEvidence?: boolean }) {
  return (
    <ol className="space-y-4">
      {items.map((r, i) => (
        <li key={r.id} className="grid gap-4 rounded-lg border p-5 md:grid-cols-[2.5rem_1fr]">
          <span className="num text-sm text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
          <div className="min-w-0 space-y-3">
            <div className="space-y-1.5">
              <span className="inline-flex h-5 items-center rounded-sm border px-1.5 text-xs text-muted-foreground">{KIND_LABEL[r.kind]}</span>
              <h3 className="text-lg font-semibold leading-snug tracking-tight">{r.action}</h3>
              <p className="max-w-[70ch] text-sm text-muted-foreground">{r.detail}</p>
            </div>
            <div className="grid gap-3 border-t pt-3 text-sm md:grid-cols-2">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  From prompt, missing in <span className="num text-foreground">{r.gapResponses}/{r.totalResponses}</span> answers
                </p>
                {linkEvidence ? (
                  <Link href={`/dashboard/runs/${r.runId}?prompt=${r.prompt.id}`} className="mt-1 block underline underline-offset-4">
                    {r.prompt.text}
                  </Link>
                ) : (
                  <p className="mt-1">{r.prompt.text}</p>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Sources cited in those answers</p>
                {r.sources.length === 0 ? (
                  <p className="mt-1 text-muted-foreground">None. These models answered from training data.</p>
                ) : (
                  <ul className="mt-1 space-y-0.5">
                    {r.sources.slice(0, 4).map((s) => (
                      <li key={s.url} className="truncate">
                        <a href={s.url} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                          {domainOf(s.url)}
                        </a>{" "}
                        <span className="text-muted-foreground">
                          {s.listsAeroLeads === null ? "" : s.listsAeroLeads ? "lists AeroLeads" : "missing AeroLeads"}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

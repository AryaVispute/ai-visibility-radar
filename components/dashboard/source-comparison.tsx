import { SampleSize } from "@/components/shared/sample-size";
import type { SourceComparison } from "@/lib/data";
import { pct } from "@/lib/format";

const LABEL = { api: "API models (free tier)", manual: "Manual samples (free web apps)" } as const;

/** API answers vs manual samples on the same prompts, one row per source. */
export function SourceComparisonTable({ data }: { data: SourceComparison }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="sr-only">AeroLeads visibility in API answers compared with manual samples on the same prompts</caption>
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-4 font-normal">Source</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Answers</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Recommend AeroLeads</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Name AeroLeads</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Share of voice</th>
            <th scope="col" className="py-2 text-right font-normal">Brands recommended per answer</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.source} className="border-b last:border-0">
              <th scope="row" className="py-3 pr-4 text-left font-medium">
                {LABEL[r.source]}
                <SampleSize n={r.answers} unit="answers" className="mt-0.5 flex" />
              </th>
              <td className="num py-3 pr-4 text-right">{r.answers}</td>
              <td className="num py-3 pr-4 text-right">{r.answers ? pct(r.ownRecommendRate, 0) : "—"}</td>
              <td className="num py-3 pr-4 text-right">{r.answers ? pct(r.ownMentionRate, 0) : "—"}</td>
              <td className="num py-3 pr-4 text-right">
                {r.shareN ? pct(r.ownShare) : "—"}
                <SampleSize n={r.shareN} unit="recs" className="flex justify-end" />
              </td>
              <td className="num py-3 text-right">{r.answers ? r.brandsPerAnswer.toFixed(1) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

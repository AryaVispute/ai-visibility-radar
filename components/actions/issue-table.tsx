import type { IssueRow } from "@/lib/actions/index-audit/issues";
import { pct } from "@/lib/format";
import { SampleSize } from "@/components/shared/sample-size";
import { isLowSample } from "@/lib/metrics";

const SEVERITY: Record<IssueRow["def"]["severity"], string> = {
  blocks: "Blocks indexing",
  coverage: "Couldn't check",
  weakens: "Weakens indexing",
  minor: "Minor",
};

function shortUrl(url: string) {
  const u = new URL(url);
  return `${u.pathname}${u.search}`;
}

/** Every issue with its share of the pages it applies to, the sections it hits and example URLs. */
export function IssueTable({ rows }: { rows: IssueRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-sm">
        <caption className="sr-only">Issues found, with pages affected and examples</caption>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-4 font-normal">Issue</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Pages</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Share</th>
            <th scope="col" className="py-2 pr-4 font-normal">Sections hit</th>
            <th scope="col" className="py-2 font-normal">Example URLs</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.def.code} className={r.affected === 0 ? "border-b align-top text-muted-foreground" : "border-b align-top"}>
              <th scope="row" className="max-w-[22rem] py-3 pr-4 text-left font-normal">
                <span className="font-medium">{r.def.label}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {SEVERITY[r.def.severity]}. {r.def.why}
                </span>
              </th>
              <td className="num py-3 pr-4 text-right whitespace-nowrap">
                {r.affected} <span className="text-muted-foreground">/ {r.of}</span>
              </td>
              <td className="num py-3 pr-4 text-right whitespace-nowrap">
                {pct(r.share, 0)}
                {isLowSample(r.of) ? <SampleSize n={r.of} className="ml-1" /> : null}
              </td>
              <td className="py-3 pr-4">
                {r.bySection.length ? (
                  <ul className="space-y-0.5">
                    {r.bySection.map((s) => (
                      <li key={s.section} className="num text-xs whitespace-nowrap">
                        {s.section} <span className="text-muted-foreground">{s.affected}/{s.of}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </td>
              <td className="py-3">
                <ul className="space-y-0.5">
                  {r.examples.map((u) => (
                    <li key={u} className="max-w-[20rem] truncate">
                      <a href={u} target="_blank" rel="noopener noreferrer" className="num text-xs underline underline-offset-2 hover:no-underline">
                        {shortUrl(u)}
                      </a>
                    </li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

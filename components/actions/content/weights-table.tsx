import { FORMAT_SPEC } from "@/lib/actions/content/drafts";
import { KIND_LABEL } from "@/lib/actions/content/topics";
import type { DraftFormat, TopicKind, Weight, Weights } from "@/lib/actions/content/types";

function Rows({ title, rows, label }: { title: string; rows: Weight[]; label: (k: string) => string }) {
  return (
    <div>
      <h3 className="mb-2 text-sm font-medium">{title}</h3>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="py-1.5 pr-3 font-normal">Group</th>
            <th scope="col" className="py-1.5 pr-3 text-right font-normal">Weight</th>
            <th scope="col" className="py-1.5 pr-3 text-right font-normal">Results</th>
            <th scope="col" className="py-1.5 font-normal">Why</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((w) => (
            <tr key={w.key} className="border-b align-top last:border-b-0">
              <td className="py-2 pr-3">{label(w.key)}</td>
              <td className={`num py-2 pr-3 text-right ${w.weight !== 1 ? "font-semibold" : "text-muted-foreground"}`}>{w.weight.toFixed(2)}</td>
              <td className="num py-2 pr-3 text-right text-muted-foreground">{w.n}</td>
              <td className="py-2 text-xs text-muted-foreground">{w.reason}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The learned weights used for this run, with the evidence behind each. */
export function WeightsTable({ weights }: { weights: Weights }) {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <Rows title="Topic kinds (multiply the topic score)" rows={weights.kinds} label={(k) => KIND_LABEL[k as TopicKind] ?? k} />
      <Rows title="Formats (order the calendar suggestions)" rows={weights.formats} label={(k) => FORMAT_SPEC[k as DraftFormat]?.name ?? k} />
    </div>
  );
}

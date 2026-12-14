import { inSentence, type IssueRow } from "@/lib/actions/index-audit/issues";
import { pct } from "@/lib/format";

/** The top fixes, ranked by sampled pages affected: a real sequence, so it's numbered. */
export function FixList({ fixes }: { fixes: IssueRow[] }) {
  const max = Math.max(1, ...fixes.map((f) => f.affected));
  return (
    <ol className="divide-y border-y">
      {fixes.map((f, i) => (
        <li key={f.def.code} className="grid gap-x-6 gap-y-2 py-4 md:grid-cols-[2.5rem_1fr_14rem]">
          <span className="num text-2xl leading-none font-medium text-muted-foreground">{i + 1}</span>
          <div className="space-y-1">
            <p className="font-medium">{f.def.fix}</p>
            <p className="text-sm text-muted-foreground">For: {inSentence(f.def.label)}.</p>
          </div>
          <div className="space-y-1.5 md:text-right">
            <p className="num text-sm">
              {f.affected} of {f.of} pages <span className="text-muted-foreground">({pct(f.share, 0)})</span>
            </p>
            <div aria-hidden className="h-1.5 w-full border">
              <div className="h-full bg-foreground" style={{ width: `${(f.affected / max) * 100}%` }} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

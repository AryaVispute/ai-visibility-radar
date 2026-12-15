import { SOURCE_LABEL } from "@/lib/actions/content/topics";
import type { Signal } from "@/lib/actions/content/types";
import { formatDate } from "@/lib/format";

/** Newest first; the rest open on demand so the page stays readable. */
const SHOWN = 25;
const compactNumber = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

/** On-topic signals as the source returned them, with where and when, newest and most-watched first. */
export function SignalList({ signals, topicLabel }: { signals: Signal[]; topicLabel: Map<string, string> }) {
  const sorted = [...signals].sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") || (b.metric ?? 0) - (a.metric ?? 0));
  const row = (s: Signal, i: number) => (
        <li key={`${s.source}-${i}-${s.text}`} className="flex flex-col gap-1 py-2.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
          <div className="min-w-0">
            {s.url ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:no-underline">
                {s.text}
              </a>
            ) : (
              <span>{s.text}</span>
            )}
            <p className="text-xs text-muted-foreground">
              {SOURCE_LABEL[s.source]}
              {s.where ? `, ${s.where}` : ""}
              {s.keyword ? <>, search “{s.keyword}”</> : null}
              {s.topicKey && topicLabel.get(s.topicKey) ? <>; topic: {topicLabel.get(s.topicKey)}</> : null}
            </p>
          </div>
          <div className="num shrink-0 text-xs text-muted-foreground sm:text-right">
            {s.metric !== null ? <span>{compactNumber.format(s.metric)} {s.source === "youtube" ? "views" : "comments"}</span> : null}
            {s.publishedAt ? <span className="block">{formatDate(s.publishedAt)}</span> : s.source.startsWith("google") ? <span className="block">live on Google</span> : null}
          </div>
        </li>
  );
  const first = sorted.slice(0, SHOWN);
  const rest = sorted.slice(SHOWN);
  return (
    <div>
      <ul className="divide-y border-y">{first.map(row)}</ul>
      {rest.length ? (
        <details className="group">
          <summary className="cursor-pointer py-3 text-sm underline underline-offset-2 hover:no-underline group-open:no-underline">
            Show all <span className="num">{sorted.length}</span> signals
          </summary>
          <ul className="divide-y border-b">{rest.map((s, i) => row(s, i + SHOWN))}</ul>
        </details>
      ) : null}
    </div>
  );
}

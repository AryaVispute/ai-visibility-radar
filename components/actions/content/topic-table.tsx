import { KIND_LABEL } from "@/lib/actions/content/topics";
import type { Topic } from "@/lib/actions/content/types";
import { ScoreBar } from "./score-bar";

/** Every topic with 2+ signals, highest score first. Ranked ones get drafts; general ones never do. */
export function TopicTable({ topics }: { topics: Topic[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th scope="col" className="w-10 py-2 pr-3 font-normal">#</th>
            <th scope="col" className="py-2 pr-3 font-normal">Topic</th>
            <th scope="col" className="py-2 pr-3 font-normal">Kind</th>
            <th scope="col" className="py-2 pr-3 text-right font-normal">Signals</th>
            <th scope="col" className="w-[40%] py-2 font-normal">Score</th>
          </tr>
        </thead>
        <tbody>
          {topics.map((t) => (
            <tr key={t.key} id={t.rank ? `topic-${t.rank}` : undefined} className="scroll-mt-20 border-b align-top last:border-b-0">
              <td className="num py-3 pr-3 text-muted-foreground">{t.rank ?? "–"}</td>
              <td className="py-3 pr-3">
                <p className={t.rank ? "font-medium" : undefined}>{t.label}</p>
                <details className="mt-1 text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Examples</summary>
                  <ul className="mt-1 space-y-0.5">
                    {t.examples.map((e) => (
                      <li key={e}>“{e}”</li>
                    ))}
                  </ul>
                </details>
              </td>
              <td className="py-3 pr-3 text-muted-foreground">{t.kind === "general" ? "General (not drafted)" : KIND_LABEL[t.kind]}</td>
              <td className="num py-3 pr-3 text-right">
                {t.signalCount}
                <span className="block text-xs text-muted-foreground">{t.sources.length} of 5 sources</span>
              </td>
              <td className="py-3">
                <ScoreBar parts={t.parts} base={t.base} weight={t.weight} score={t.score} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

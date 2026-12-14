import { INTENT_LABEL } from "@/lib/actions/community/report";
import type { Thread, ThreadDraft } from "@/lib/actions/community/types";
import { formatDate } from "@/lib/format";

const isRedirect = (url: string) => url.startsWith("https://www.google.com/goto?");

/** Ranked threads from Google's results. The draft link column renders only when drafts are passed (admins). */
export function ThreadTable({ threads, drafts }: { threads: Thread[]; drafts: ThreadDraft[] | null }) {
  if (threads.length === 0) return <p className="text-sm text-muted-foreground">No threads match these filters.</p>;
  const byUrl = new Map((drafts ?? []).map((d) => [d.url, d]));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[54rem] text-sm">
        <caption className="sr-only">Community threads asking about email finders and lead-gen tools, best first</caption>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-normal">#</th>
            <th scope="col" className="py-2 pr-4 font-normal">Thread</th>
            <th scope="col" className="py-2 pr-4 font-normal">Intent</th>
            <th scope="col" className="py-2 pr-4 font-normal">Posted</th>
            <th scope="col" className="py-2 pr-4 font-normal">Names</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Score</th>
            {drafts ? <th scope="col" className="py-2 font-normal">Draft</th> : null}
          </tr>
        </thead>
        <tbody>
          {threads.map((t) => {
            const d = byUrl.get(t.url);
            return (
              <tr key={t.url} className="border-b align-top">
                <td className="num py-3 pr-3 text-muted-foreground">{t.rank}</td>
                <th scope="row" className="max-w-[26rem] py-3 pr-4 text-left font-normal">
                  <a href={t.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2 hover:no-underline">
                    {t.title}
                  </a>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t.platform === "reddit" ? (t.community ?? "Reddit") : "Quora"}
                    {t.comments !== null ? (
                      <>
                        , <span className="num">{t.comments}</span>
                        {t.comments >= 10 ? "+" : ""} comments
                      </>
                    ) : null}
                    {isRedirect(t.url) ? ", link opens through Google" : null}
                  </span>
                  {t.snippet ? <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{t.snippet}</span> : null}
                </th>
                <td className="py-3 pr-4">{INTENT_LABEL[t.intent]}</td>
                <td className="py-3 pr-4 text-muted-foreground">{t.postedAt ? <span className="num">{formatDate(t.postedAt)}</span> : t.dateText}</td>
                <td className="py-3 pr-4">
                  {t.competitors.join(", ") || <span className="text-muted-foreground">No tracked tool</span>}
                  {t.aeroleadsNamed ? <span className="mt-1 block text-xs font-semibold underline">AeroLeads named</span> : null}
                </td>
                <td className="num py-3 pr-4 text-right font-medium">{t.score}</td>
                {drafts ? (
                  <td className="py-3">
                    {d?.status === "ok" ? (
                      <a href={`#reply-${t.rank}`} className="underline underline-offset-2 hover:no-underline">
                        View draft
                      </a>
                    ) : (
                      <span className="text-muted-foreground">{d?.status === "rejected" ? "Rejected" : t.rank ? "None" : "Not ranked"}</span>
                    )}
                  </td>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

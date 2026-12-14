import type { AeroFact } from "@/lib/actions/mention-gaps/types";
import type { Thread, ThreadDraft } from "@/lib/actions/community/types";

/** Admin-only reply viewer: one collapsible draft per top thread, with a posting checklist and the facts it cites. */
export function ReplyList({ threads, drafts, facts }: { threads: Thread[]; drafts: ThreadDraft[]; facts: AeroFact[] }) {
  const byUrl = new Map(drafts.map((d) => [d.url, d]));
  const factById = new Map(facts.map((f) => [f.id, f]));
  return (
    <ol className="divide-y border-y">
      {threads.map((t) => {
        const d = byUrl.get(t.url);
        const where = t.platform === "reddit" ? (t.community ?? "the subreddit") : "Quora";
        return (
          <li key={t.url} id={`reply-${t.rank}`} className="scroll-mt-20 py-3">
            <details>
              <summary className="cursor-pointer text-sm">
                <span className="num mr-2 text-muted-foreground">{t.rank}</span>
                {t.title}
                <span className="text-muted-foreground">
                  {" "}
                  {d?.status === "ok" ? `drafted by ${d.model}${d.mentionsAeroLeads ? "" : ", no AeroLeads mention"}` : d?.status === "rejected" ? "draft rejected by the checks" : "no draft"}
                </span>
              </summary>
              <div className="mt-3 space-y-3 pl-6">
                <p className="max-w-[75ch] border-l-2 border-foreground pl-3 text-sm">
                  Before posting:{" "}
                  <a href={t.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:no-underline">
                    open the thread
                  </a>{" "}
                  and read all of it, check {where}’s rules on self-promotion and links, and edit the reply so it answers what was actually asked. Post from your own
                  account, keep the disclosure, and drop the link if the rules don’t allow one.
                </p>
                {d?.status === "ok" && d.reply ? (
                  <>
                    <pre className="max-w-[75ch] whitespace-pre-wrap rounded-md border p-4 font-sans text-sm leading-relaxed">{d.reply}</pre>
                    {d.factIds.length ? (
                      <div className="text-xs text-muted-foreground">
                        <p>Facts used, quoted from aeroleads.com:</p>
                        <ul className="mt-1 space-y-0.5">
                          {d.factIds.map((id) => (
                            <li key={id}>
                              <span className="num">{id}</span> {factById.get(id)?.text}{" "}
                              {factById.get(id) ? (
                                <a href={factById.get(id)!.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                                  source
                                </a>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">{d?.note ?? "No draft for this thread."}</p>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

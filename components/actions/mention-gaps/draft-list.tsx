import type { AeroFact, GapPage, GapPrivate } from "@/lib/actions/mention-gaps/types";

/** Admin-only draft viewer: one collapsible draft per opportunity, with the facts it cites. */
export function DraftList({ pages, privates, facts }: { pages: GapPage[]; privates: GapPrivate[]; facts: AeroFact[] }) {
  const priv = new Map(privates.map((p) => [p.url, p]));
  const factById = new Map(facts.map((f) => [f.id, f]));
  return (
    <ol className="divide-y border-y">
      {pages.map((p) => {
        const d = priv.get(p.url);
        return (
          <li key={p.url} id={`draft-${p.rank}`} className="scroll-mt-20 py-3">
            <details>
              <summary className="cursor-pointer text-sm">
                <span className="num mr-2 text-muted-foreground">{p.rank}</span>
                {p.host}
                <span className="text-muted-foreground">
                  {" "}
                  {d?.pitchStatus === "ok" ? `drafted by ${d.pitchModel}` : d?.pitchStatus === "rejected" ? "draft rejected by the checks" : "no draft"}
                </span>
              </summary>
              <div className="mt-3 space-y-3 pl-6">
                {d?.pitchStatus === "ok" ? (
                  <>
                    <p className="text-sm">
                      <span className="text-muted-foreground">Subject: </span>
                      {d.pitchSubject}
                    </p>
                    <pre className="max-w-[75ch] whitespace-pre-wrap rounded-md border p-4 font-sans text-sm leading-relaxed">{d.pitchBody}</pre>
                    <div className="text-xs text-muted-foreground">
                      <p>Facts used, quoted from aeroleads.com:</p>
                      <ul className="mt-1 space-y-0.5">
                        {d.pitchFactIds.map((id) => (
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
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">{d?.pitchNote ?? "No draft for this page."}</p>
                )}
              </div>
            </details>
          </li>
        );
      })}
    </ol>
  );
}

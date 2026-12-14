import type { GapPage, GapPrivate } from "@/lib/actions/mention-gaps/types";

const VENDOR_REASON_LABEL = {
  "known vendor": "A sales or data tool company (hand-checked list)",
  "tool name": "The domain matches a sales tool the radar found",
  "lists own product": "The article lists the site’s own product",
} as const;

/** Ranked opportunities. Author and contact columns render only when privates are passed (admins). */
export function OpportunityTable({ pages, privates }: { pages: GapPage[]; privates: GapPrivate[] | null }) {
  if (pages.length === 0) return <p className="text-sm text-muted-foreground">No opportunities match these filters.</p>;
  const priv = new Map((privates ?? []).map((p) => [p.url, p]));
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[52rem] text-sm">
        <caption className="sr-only">Pages that list competitors but not AeroLeads, best first</caption>
        <thead>
          <tr className="border-b text-left text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-normal">#</th>
            <th scope="col" className="py-2 pr-4 font-normal">Page</th>
            <th scope="col" className="py-2 pr-4 font-normal">Type</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Google</th>
            <th scope="col" className="py-2 pr-4 font-normal">Lists</th>
            <th scope="col" className="py-2 pr-4 text-right font-normal">Score</th>
            {privates ? (
              <>
                <th scope="col" className="py-2 pr-4 font-normal">Author</th>
                <th scope="col" className="py-2 font-normal">Contact</th>
              </>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {pages.map((p) => {
            const d = priv.get(p.url);
            const contact = d?.writeForUsUrl ?? d?.contactUrl ?? null;
            return (
              <tr key={p.url} className="border-b align-top">
                <td className="num py-3 pr-3 text-muted-foreground">{p.rank}</td>
                <th scope="row" className="max-w-[22rem] py-3 pr-4 text-left font-normal">
                  <a href={p.finalUrl ?? p.url} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2 hover:no-underline">
                    {p.title ?? p.searchTitle}
                  </a>
                  <span className="num mt-0.5 block text-xs text-muted-foreground">{p.host}</span>
                </th>
                <td className="py-3 pr-4">
                  {p.pageType}
                  {p.vendorBlog ? (
                    <span
                      title={VENDOR_REASON_LABEL[p.vendorReason ?? "lists own product"]}
                      className="mt-1 block w-fit rounded-sm border border-dashed border-foreground/50 px-1 text-[0.6875rem] leading-4"
                    >
                      Vendor blog
                    </span>
                  ) : null}
                </td>
                <td className="num py-3 pr-4 text-right">{p.bestPosition}</td>
                <td className="py-3 pr-4">{p.competitors.join(", ")}</td>
                <td className="num py-3 pr-4 text-right font-medium">{p.score}</td>
                {privates ? (
                  <>
                    <td className="py-3 pr-4">{d?.author ?? <span className="text-muted-foreground">Not published</span>}</td>
                    <td className="py-3">
                      {contact ? (
                        <a href={contact} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:no-underline">
                          {d?.writeForUsUrl ? "Write for us" : "Contact page"}
                        </a>
                      ) : (
                        <span className="text-muted-foreground">None linked</span>
                      )}
                      {d?.pitchStatus === "ok" ? (
                        <a href={`#draft-${p.rank}`} className="mt-1 block text-xs underline underline-offset-2 hover:no-underline">
                          View draft
                        </a>
                      ) : null}
                    </td>
                  </>
                ) : null}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

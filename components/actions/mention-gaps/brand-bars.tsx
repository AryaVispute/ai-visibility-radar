import { OWN_BRAND, type Brand } from "@/lib/types";

/** Pages naming each brand. AeroLeads solid, competitors gray; every bar labelled with its count. */
export function BrandBars({ counts, total }: { counts: { brand: Brand; pages: number }[]; total: number }) {
  const max = Math.max(1, ...counts.map((c) => c.pages));
  return (
    <ul className="space-y-2" aria-label={`Pages naming each brand, out of ${total} read`}>
      {counts.map((c) => {
        const own = c.brand === OWN_BRAND;
        return (
          <li key={c.brand} className="grid grid-cols-[7rem_1fr_3.5rem] items-center gap-3 text-sm">
            <span className={own ? "font-semibold underline underline-offset-4" : ""}>{c.brand}</span>
            <div aria-hidden className="h-3 w-full">
              <div className={own ? "h-full bg-foreground" : "h-full bg-muted-foreground/45"} style={{ width: `${(c.pages / max) * 100}%`, minWidth: c.pages ? 2 : 0 }} />
            </div>
            <span className="num text-right">
              {c.pages}
              <span className="text-muted-foreground">/{total}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

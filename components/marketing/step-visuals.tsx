import { VerifiedBadge } from "@/components/shared/verified-badge";
import type { Model } from "@/lib/types";
import type { ReactNode } from "react";

function Frame({ children }: { children: ReactNode }) {
  return <div className="flex h-full w-full flex-col justify-center gap-3 border bg-muted p-4 pt-12 text-xs text-foreground sm:gap-5 sm:p-6 sm:pt-14 sm:text-sm md:p-10 md:pt-16">{children}</div>;
}

/** Step 1: one prompt fans out to every model. */
export function AskVisual({ prompt, models }: { prompt: string; models: Model[] }) {
  return (
    <Frame>
      <div className="rounded-md border bg-background p-3 leading-snug sm:p-4">{prompt}</div>
      <ul className="grid grid-cols-2 gap-1.5 sm:gap-2">
        {models.map((m) => (
          <li key={m.id} className="flex items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 sm:px-3 sm:py-2">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-foreground" />
            <span className="truncate">{m.displayName}</span>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/** Step 2: brand mentions pulled out of the answer and checked. */
export function ExtractVisual({ rows }: { rows: { brand: string; position: number; verified: boolean }[] }) {
  return (
    <Frame>
      <p className="leading-relaxed">
        1. <span className="mention">Apollo</span>: a large database plus sequencing… 2. <span className="mention">Hunter</span>: the go-to for
        finding emails by domain… 3. <span className="mention-own">AeroLeads</span>: finds emails and phone numbers straight from LinkedIn…
      </p>
      <table className="w-full rounded-md border bg-background">
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.brand} className={r.brand === "AeroLeads" ? "font-semibold" : undefined}>
              <td className="num w-10 px-3 py-1.5 text-muted-foreground sm:py-2">#{r.position}</td>
              <td className="px-3 py-2">{r.brand}</td>
              <td className="px-3 py-2 text-right">
                <VerifiedBadge verified={r.verified} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Frame>
  );
}

/** Step 3: a gap and the action it produces. */
export function ActVisual({ prompt, competitors, missing, total, action }: { prompt: string; competitors: string[]; missing: number; total: number; action: string }) {
  return (
    <Frame>
      <div className="rounded-md border bg-background p-3 sm:p-4">
        <div className="flex items-start justify-between gap-4">
          <p className="leading-snug">{prompt}</p>
          <span className="num shrink-0 text-lg font-medium">
            {missing}/{total}
          </span>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Recommended instead: {competitors.join(", ")}</p>
      </div>
      <div className="rounded-md border border-foreground bg-background p-3 sm:p-4">
        <p className="text-xs text-muted-foreground">Next action</p>
        <p className="mt-1 font-semibold leading-snug">{action}</p>
      </div>
    </Frame>
  );
}

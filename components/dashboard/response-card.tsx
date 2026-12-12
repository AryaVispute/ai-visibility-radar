import { Globe } from "lucide-react";
import { HighlightedResponse } from "@/components/shared/highlighted-response";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import type { ResponseDetail } from "@/lib/data";
import { capitalize, formatMs } from "@/lib/format";
import { domainOf } from "@/lib/metrics";
import { OWN_BRAND, type Model } from "@/lib/types";
import { cn } from "@/lib/utils";

/** One model's answer to one prompt, with extracted mentions and citations. */
export function ResponseCard({ response, model }: { response: ResponseDetail; model: Model }) {
  const own = response.mentions.find((m) => m.brand === OWN_BRAND);
  return (
    <article className="rounded-lg border" aria-labelledby={`${response.id}-model`}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 id={`${response.id}-model`} className="font-semibold">{model.displayName}</h3>
          {model.hasWebSearch ? (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Globe aria-hidden className="size-3" /> Web search
            </span>
          ) : null}
          <span className="num text-xs text-muted-foreground">{formatMs(response.latencyMs)}</span>
        </div>
        <p className={cn("text-sm", own ? "font-semibold" : "text-muted-foreground")}>
          {own ? (
            <>
              AeroLeads at <span className="num">#{own.position}</span>
            </>
          ) : (
            "AeroLeads not mentioned"
          )}
        </p>
      </header>

      <div className="grid gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <HighlightedResponse text={response.rawText} className="max-w-[70ch]" />

        <div className="space-y-5 text-sm">
          <div>
            <h4 className="mb-2 text-xs text-muted-foreground">Extracted mentions</h4>
            <table className="w-full">
              <caption className="sr-only">Brands mentioned by {model.displayName}</caption>
              <thead className="sr-only">
                <tr>
                  <th scope="col">Position</th>
                  <th scope="col">Brand</th>
                  <th scope="col">Sentiment</th>
                  <th scope="col">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {response.mentions.map((m) => (
                  <tr key={m.id} className={m.brand === OWN_BRAND ? "font-semibold" : undefined}>
                    <td className="num w-7 py-1.5 text-muted-foreground">{m.position}</td>
                    <td className="py-1.5">{m.brand}</td>
                    <td className="py-1.5 text-xs text-muted-foreground">{capitalize(m.sentiment)}</td>
                    <td className="py-1.5 text-right">
                      <VerifiedBadge verified={m.verified} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <h4 className="mb-2 text-xs text-muted-foreground">Cited sources</h4>
            {response.citedUrls.length === 0 ? (
              <p className="text-muted-foreground">None. This model answered without web search.</p>
            ) : (
              <ul className="space-y-1.5">
                {response.citedUrls.map((url) => (
                  <li key={url} className="truncate">
                    <a href={url} target="_blank" rel="noreferrer" className="underline decoration-muted-foreground underline-offset-4 hover:decoration-foreground" title={url}>
                      {domainOf(url)}
                      <span className="text-muted-foreground">{new URL(url).pathname === "/" ? "" : new URL(url).pathname}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

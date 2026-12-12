import { CircleAlert, CircleDashed, Globe, Scissors } from "lucide-react";
import { HighlightedResponse } from "@/components/shared/highlighted-response";
import { ManualTag } from "@/components/shared/manual-tag";
import { VerifiedBadge } from "@/components/shared/verified-badge";
import type { ResponseDetail } from "@/lib/data";
import { capitalize, formatMs, formatTokens, providerName } from "@/lib/format";
import { domainOf } from "@/lib/metrics";
import { OWN_BRAND, type Model } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ResponseCardProps {
  response: ResponseDetail;
  model: Model;
  /** Brand mentions have been extracted for this run (each answer also has its own status). */
  analyzed: boolean;
}

const TYPE_LABEL = { recommended: "Recommended", mentioned: "Named only", warned_against: "Warned against" } as const;

function isAnalyzed(response: ResponseDetail, runAnalyzed: boolean) {
  return response.analysisStatus === "done" || (runAnalyzed && response.mentions.length > 0);
}

function Verdict({ response, analyzed }: Omit<ResponseCardProps, "model">) {
  if (response.status === "error") {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
        <CircleAlert aria-hidden className="size-4" /> Error
      </p>
    );
  }
  if (response.status === "skipped") {
    return (
      <p className="inline-flex items-center gap-1.5 text-sm font-semibold">
        <CircleDashed aria-hidden className="size-4" /> Skipped
      </p>
    );
  }
  if (!isAnalyzed(response, analyzed)) {
    return <p className="text-sm text-muted-foreground">{response.analysisStatus === "error" ? "Analysis failed; retried next time" : "Not analyzed yet"}</p>;
  }
  const own = response.mentions.find((m) => m.brand === OWN_BRAND);
  return (
    <p className={cn("text-sm", own?.mentionType === "recommended" ? "font-semibold" : "text-muted-foreground")}>
      {!own ? (
        "AeroLeads not mentioned"
      ) : own.mentionType === "recommended" ? (
        <>
          AeroLeads recommended at <span className="num">#{own.position}</span>
        </>
      ) : own.mentionType === "warned_against" ? (
        "AeroLeads warned against"
      ) : (
        "AeroLeads named, not recommended"
      )}
    </p>
  );
}

function Mentions({ response, model, analyzed }: ResponseCardProps) {
  if (!isAnalyzed(response, analyzed)) {
    return <p className="text-muted-foreground">Not analyzed yet. Use Analyze run to extract brand mentions.</p>;
  }
  if (response.mentions.length === 0) return <p className="text-muted-foreground">No tracked brands named.</p>;
  return (
    <table className="w-full">
      <caption className="sr-only">Brands mentioned by {model.displayName}</caption>
      <thead className="sr-only">
        <tr>
          <th scope="col">Position</th>
          <th scope="col">Brand</th>
          <th scope="col">How</th>
          <th scope="col">Sentiment</th>
          <th scope="col">Verification</th>
        </tr>
      </thead>
      <tbody className="divide-y">
        {response.mentions.map((m) => (
          <tr key={m.id} className={m.brand === OWN_BRAND ? "font-semibold" : undefined}>
            <td className="num w-7 py-1.5 text-muted-foreground">{m.position}</td>
            <td className="py-1.5" title={m.evidence ?? undefined}>
              {m.brand}
            </td>
            <td className={cn("py-1.5 text-xs", m.mentionType === "recommended" ? "text-foreground" : "text-muted-foreground")}>{TYPE_LABEL[m.mentionType]}</td>
            <td className="py-1.5 text-xs text-muted-foreground">{capitalize(m.sentiment)}</td>
            <td className="py-1.5 text-right">
              <VerifiedBadge verified={m.verified} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CitedSources({ response, model }: Pick<ResponseCardProps, "response" | "model">) {
  if (response.citedUrls.length === 0) {
    const why = response.source === "manual" ? "None pasted with this answer." : model.hasWebSearch ? "None." : "None. No web search was used; links appear only if the model wrote them.";
    return <p className="text-muted-foreground">{why}</p>;
  }
  return (
    <ul className="space-y-1.5">
      {response.citedUrls.map((url) => {
        const path = new URL(url).pathname;
        return (
          <li key={url} className="truncate">
            <a href={url} target="_blank" rel="noreferrer" className="underline decoration-muted-foreground underline-offset-4 hover:decoration-foreground" title={url}>
              {domainOf(url)}
              <span className="text-muted-foreground">{path === "/" ? "" : path}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/** The answer stopped at the output-token cap, so brands listed late may be missing. */
function TruncatedBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-sm border border-foreground px-1.5 py-0.5 font-sans font-medium text-foreground"
      title="The model hit its output-token limit and stopped mid-answer. Brands it would have listed at the end may be missing."
    >
      <Scissors aria-hidden className="size-3" /> Truncated
      <span className="sr-only">: stopped at the output-token limit; brands listed late may be missing</span>
    </span>
  );
}

/** One model's outcome for one prompt: the answer with mentions and citations, or why there is none. */
export function ResponseCard({ response, model, analyzed }: ResponseCardProps) {
  const manual = response.source === "manual";
  const tokens = formatTokens(response.tokensIn, response.tokensOut);
  const headingId = `${response.id}-model`;
  return (
    <article className={cn("rounded-lg border", response.status === "skipped" && "border-dashed")} aria-labelledby={headingId}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-5 py-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 id={headingId} className="font-semibold">
              {model.displayName}
            </h3>
            {manual ? <ManualTag /> : <span className="text-xs text-muted-foreground">{providerName(model.provider)}</span>}
            {model.hasWebSearch ? (
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Globe aria-hidden className="size-3" /> Web search
              </span>
            ) : null}
          </div>
          {response.status === "ok" && !manual ? (
            <p className="num flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {response.latencyMs !== null ? <span>{formatMs(response.latencyMs)}</span> : null}
              {tokens ? <span>{tokens} tokens</span> : null}
              {response.truncated ? <TruncatedBadge /> : null}
            </p>
          ) : null}
        </div>
        <Verdict response={response} analyzed={analyzed} />
      </header>

      {response.status === "ok" ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_17rem]">
          <HighlightedResponse text={response.rawText} className="max-w-[70ch]" />
          <div className="space-y-5 text-sm">
            <div>
              <h4 className="mb-2 text-xs text-muted-foreground">Extracted mentions</h4>
              <Mentions response={response} model={model} analyzed={analyzed} />
            </div>
            <div>
              <h4 className="mb-2 text-xs text-muted-foreground">Cited sources</h4>
              <CitedSources response={response} model={model} />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-1 px-5 py-4 text-sm">
          <p className="font-medium">{response.status === "error" ? "No answer: the request failed after retries." : "Not sent: a free daily limit was reached."}</p>
          <p className="num break-words text-xs text-muted-foreground">{response.error}</p>
        </div>
      )}
    </article>
  );
}

/** Placeholder for an API model that hasn't been asked this prompt yet. */
export function PendingCard({ model }: { model: Model }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-5 py-3 text-sm">
      <span className="font-semibold">{model.displayName}</span>
      <span className="text-muted-foreground">Not asked yet. Continue the run to collect this answer.</span>
    </div>
  );
}

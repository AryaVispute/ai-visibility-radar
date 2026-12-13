import Link from "next/link";
import { Search } from "lucide-react";
import type { Insight, InsightKind, Prompt } from "@/lib/types";
import { domainOf } from "@/lib/metrics";
import { cn } from "@/lib/utils";

const GROUPS: { kind: InsightKind; title: string; description: string }[] = [
  { kind: "gap_action", title: "Gaps to close", description: "Questions where models recommend two or more competitors and not AeroLeads." },
  { kind: "content_idea", title: "Content to publish", description: "Ideas from a free model, kept only when every answer they cite is a real answer from the gap." },
  { kind: "outreach_target", title: "Where to get listed", description: "Search queries to find pages worth pitching, and sites the models linked to." },
  { kind: "new_competitor", title: "Brands we don't track yet", description: "Tools the models recommended that aren't in the tracked list. Each name was checked against the answer text." },
];

function googleUrl(query: string) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

function Evidence({ insight, promptText }: { insight: Insight; promptText: Map<string, string> }) {
  const { promptIds, responseIds, urls, queries } = insight.evidence;
  const firstPrompt = promptIds[0];
  return (
    <div className="space-y-3 text-sm">
      {queries.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Google searches to run (search queries, not sites we found)</p>
          <ul className="space-y-1">
            {queries.map((q) => (
              <li key={q}>
                <a href={googleUrl(q)} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1.5 font-mono text-[13px] underline decoration-muted-foreground underline-offset-4 hover:decoration-foreground">
                  <Search aria-hidden className="mt-0.5 size-3.5 shrink-0" />
                  {q}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {urls.length > 0 ? (
        <div>
          <p className="mb-1.5 text-xs text-muted-foreground">Links the models wrote</p>
          <ul className="space-y-1">
            {urls.slice(0, 4).map((u) => (
              <li key={u} className="truncate">
                <a href={u} target="_blank" rel="noreferrer" className="underline decoration-muted-foreground underline-offset-4 hover:decoration-foreground" title={u}>
                  {domainOf(u)}
                  <span className="text-muted-foreground">{new URL(u).pathname === "/" ? "" : new URL(u).pathname}</span>
                </a>
              </li>
            ))}
            {urls.length > 4 ? <li className="num text-xs text-muted-foreground">+{urls.length - 4} more</li> : null}
          </ul>
        </div>
      ) : null}
      {firstPrompt ? (
        <p>
          <Link
            href={`/dashboard/runs/${insight.runId}?prompt=${firstPrompt}`}
            className="underline underline-offset-4"
            title={promptText.get(firstPrompt)}
          >
            See the {responseIds.length} answer{responseIds.length === 1 ? "" : "s"}
          </Link>
          {promptIds.length > 1 ? <span className="text-muted-foreground"> across {promptIds.length} prompts</span> : null}
        </p>
      ) : null}
    </div>
  );
}

function InsightCard({ insight, promptText }: { insight: Insight; promptText: Map<string, string> }) {
  const [lead, why] = insight.body.split("\n\nWhy: ");
  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t py-5 first:border-t-0 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,18rem)]">
      <p className="num text-sm" title={`Priority ${insight.priority} of 5, 1 is most urgent`}>
        <span className="sr-only">Priority </span>P{insight.priority}
      </p>
      <div className="space-y-2">
        <h3 className="font-semibold leading-snug">{insight.title}</h3>
        <p className="max-w-[65ch] text-sm text-muted-foreground">{lead}</p>
        {why ? (
          <p className="max-w-[65ch] text-sm">
            <span className="font-medium">Why: </span>
            {why}
          </p>
        ) : null}
        <p className={cn("inline-block rounded-sm border px-1.5 text-xs", insight.source === "llm" ? "border-dashed border-foreground" : "text-muted-foreground")}>
          {insight.source === "llm" ? "Free-model suggestion, evidence checked" : "Computed from the answers"}
        </p>
      </div>
      <Evidence insight={insight} promptText={promptText} />
    </article>
  );
}

/** Insight cards grouped by kind, each group sorted by priority. */
export function InsightGroups({
  insights,
  prompts,
  showCounts = true,
}: {
  insights: Insight[];
  prompts: Pick<Prompt, "id" | "text">[];
  /** Show each group's item count (off where only a subset is shown, as on /report). */
  showCounts?: boolean;
}) {
  const promptText = new Map(prompts.map((p) => [p.id, p.text]));
  return (
    <div className="space-y-10">
      {GROUPS.map((g) => {
        const items = insights.filter((i) => i.kind === g.kind).sort((a, b) => a.priority - b.priority);
        if (items.length === 0) return null;
        return (
          <section key={g.kind} aria-labelledby={`group-${g.kind}`} className="rounded-lg border px-5 pt-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
              <div className="space-y-1">
                <h2 id={`group-${g.kind}`} className="font-semibold tracking-tight">
                  {g.title}
                </h2>
                <p className="text-sm text-muted-foreground">{g.description}</p>
              </div>
              {showCounts ? <p className="num text-sm text-muted-foreground">{items.length}</p> : null}
            </div>
            {items.map((i) => (
              <InsightCard key={i.id} insight={i} promptText={promptText} />
            ))}
          </section>
        );
      })}
    </div>
  );
}

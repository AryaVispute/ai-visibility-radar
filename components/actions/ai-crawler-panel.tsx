import type { AiCrawlerAccess } from "@/lib/actions/index-audit/ai-crawlers";

function statusText(c: AiCrawlerAccess): string {
  if (c.status === "allowed") return "Allowed";
  if (c.status === "blocked") return "Blocked";
  return `Not mentioned (follows the * rules: ${c.fallbackAllowed ? "allowed" : "blocked"})`;
}

interface AiCrawlerPanelProps {
  crawlers: AiCrawlerAccess[];
  challenged: number;
  sampled: number;
  /** AeroLeads' share of AI recommendations from the radar, preformatted (e.g. "1.4%"), or null when no run exists. */
  shareOfVoice: string | null;
}

/** robots.txt rules per AI crawler, plus why the bot challenge matters for AI visibility. */
export function AiCrawlerPanel({ crawlers, challenged, sampled, shareOfVoice }: AiCrawlerPanelProps) {
  return (
    <div className="space-y-5">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <caption className="sr-only">What robots.txt says to each AI crawler</caption>
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th scope="col" className="py-2 pr-4 font-normal">Crawler</th>
              <th scope="col" className="py-2 pr-4 font-normal">Run by</th>
              <th scope="col" className="py-2 pr-4 font-normal">Used for</th>
              <th scope="col" className="py-2 font-normal">robots.txt says</th>
            </tr>
          </thead>
          <tbody>
            {crawlers.map((c) => (
              <tr key={c.agent} className="border-b">
                <th scope="row" className="num py-2 pr-4 text-left font-normal">{c.agent}</th>
                <td className="py-2 pr-4">{c.owner}</td>
                <td className="py-2 pr-4 text-muted-foreground">{c.purpose}</td>
                <td className={c.status === "blocked" ? "py-2 font-semibold" : c.status === "not_mentioned" ? "py-2 text-muted-foreground" : "py-2"}>{statusText(c)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="max-w-[75ch] space-y-2 border-l-2 border-foreground pl-4 text-sm">
        <p>
          robots.txt is only half the story. Our audit crawler was allowed by robots.txt but still got Cloudflare’s bot challenge on{" "}
          <span className="num">{challenged}</span> of <span className="num">{sampled}</span> pages. The same challenge may also stop AI crawlers, even the
          ones allowed above. If they can’t read AeroLeads’ pages, AI tools have little to quote about AeroLeads, which could help explain its low share
          of AI recommendations{shareOfVoice ? <> (<span className="num">{shareOfVoice}</span> in the radar)</> : null}. We can’t test this from outside
          without pretending to be those crawlers, and we don’t.
        </p>
        <p className="text-muted-foreground">
          Worth checking: Cloudflare’s bot settings (Bot Fight Mode and AI crawler blocking) and Security events filtered by these user agents, and
          Search Console’s Crawl stats for 403 responses.
        </p>
      </div>
    </div>
  );
}

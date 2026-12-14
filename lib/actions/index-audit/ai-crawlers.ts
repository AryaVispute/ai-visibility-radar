/** What robots.txt tells each AI crawler. Read from the stored robots.txt only: no crawler is ever impersonated. Pure. */
import { isAllowed, namesAgent, type Robots } from "./robots";

export interface AiCrawler {
  agent: string;
  owner: string;
  purpose: string;
}

export const AI_CRAWLERS: AiCrawler[] = [
  { agent: "GPTBot", owner: "OpenAI", purpose: "Collects training data" },
  { agent: "ChatGPT-User", owner: "OpenAI", purpose: "Opens pages when a ChatGPT user asks" },
  { agent: "OAI-SearchBot", owner: "OpenAI", purpose: "Indexes pages for ChatGPT search" },
  { agent: "ClaudeBot", owner: "Anthropic", purpose: "Collects training data" },
  { agent: "Claude-User", owner: "Anthropic", purpose: "Opens pages when a Claude user asks" },
  { agent: "PerplexityBot", owner: "Perplexity", purpose: "Indexes pages for Perplexity answers" },
  { agent: "Google-Extended", owner: "Google", purpose: "Lets Gemini use pages (a robots.txt token, not a separate crawler)" },
  { agent: "CCBot", owner: "Common Crawl", purpose: "Open web crawl many AI models train on" },
];

export type AccessStatus = "allowed" | "blocked" | "not_mentioned";

export interface AiCrawlerAccess extends AiCrawler {
  status: AccessStatus;
  /** For "not mentioned": whether the * group lets it fetch the home page. */
  fallbackAllowed: boolean | null;
}

export function aiCrawlerAccess(robots: Robots, site: string): AiCrawlerAccess[] {
  const home = new URL("/", site).toString();
  return AI_CRAWLERS.map((c) => {
    const allowed = isAllowed(robots, c.agent, home);
    if (!namesAgent(robots, c.agent)) return { ...c, status: "not_mentioned", fallbackAllowed: allowed };
    return { ...c, status: allowed ? "allowed" : "blocked", fallbackAllowed: null };
  });
}

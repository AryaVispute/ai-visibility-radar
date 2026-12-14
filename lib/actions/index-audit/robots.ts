/**
 * Minimal robots.txt parser (RFC 9309): groups by user agent, longest-match
 * Allow/Disallow with * and $ wildcards, Crawl-delay and Sitemap lines. Pure.
 */

interface Rule {
  allow: boolean;
  pattern: string;
}

interface Group {
  agents: string[];
  rules: Rule[];
  crawlDelay: number | null;
}

export interface Robots {
  groups: Group[];
  sitemaps: string[];
}

export function parseRobots(text: string): Robots {
  const groups: Group[] = [];
  const sitemaps: string[] = [];
  let current: Group | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [], crawlDelay: null };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") {
      if (value) sitemaps.push(value);
    } else if (current && (key === "allow" || key === "disallow")) {
      // An empty Disallow allows everything: no rule needed.
      if (value) current.rules.push({ allow: key === "allow", pattern: value });
    } else if (current && key === "crawl-delay") {
      const n = Number(value);
      if (Number.isFinite(n) && n >= 0) current.crawlDelay = n;
    }
  }
  return { groups, sitemaps };
}

/** The group for our user agent: the most specific product-token match, else "*". */
function groupFor(robots: Robots, userAgent: string): Group | null {
  const token = userAgent.split("/")[0].toLowerCase();
  let best: Group | null = null;
  let bestLen = -1;
  for (const g of robots.groups) {
    for (const a of g.agents) {
      if (a !== "*" && token.includes(a) && a.length > bestLen) {
        best = g;
        bestLen = a.length;
      }
    }
  }
  return best ?? robots.groups.find((g) => g.agents.includes("*")) ?? null;
}

function patternToRegex(pattern: string): RegExp {
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

/** True when robots.txt lets our user agent fetch this URL's path + query. */
export function isAllowed(robots: Robots, userAgent: string, url: string): boolean {
  const group = groupFor(robots, userAgent);
  if (!group) return true;
  const u = new URL(url);
  const path = `${u.pathname}${u.search}`;
  let match: Rule | null = null;
  for (const rule of group.rules) {
    if (!patternToRegex(rule.pattern).test(path)) continue;
    const len = rule.pattern.length;
    // Longest pattern wins; on a tie, Allow wins.
    if (!match || len > match.pattern.length || (len === match.pattern.length && rule.allow)) match = rule;
  }
  return match ? match.allow : true;
}

export function crawlDelayFor(robots: Robots, userAgent: string): number | null {
  return groupFor(robots, userAgent)?.crawlDelay ?? null;
}

export function ruleCountFor(robots: Robots, userAgent: string): number {
  return groupFor(robots, userAgent)?.rules.length ?? 0;
}

/** True when a group names this user agent exactly (not just "*"). */
export function namesAgent(robots: Robots, agent: string): boolean {
  const a = agent.toLowerCase();
  return robots.groups.some((g) => g.agents.includes(a));
}

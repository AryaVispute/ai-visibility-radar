/**
 * The founder's marketing task list (his "Tasks" sheet), summarized in 7 groups
 * and triaged in his own column format. Written by hand: words only. Every
 * number on the Growth Plan page comes from live data (lib/actions/summary.ts).
 * No staff names or personal accounts from the sheet appear here.
 */

export type TaskStatus = "Do now" | "Later" | "Skip";
export type TaskPriority = "High" | "Medium" | "Low";
export type ModuleKey = "index-health" | "mention-gaps" | "community" | "content";

export interface TaskGroup {
  id: string;
  name: string;
  /** One line: what his list asks for in this group. */
  summary: string;
}

export interface TriageRow {
  group: string;
  task: string;
  status: TaskStatus;
  priority: TaskPriority;
  recommendation: string;
  accounts: string;
  agentAccess: string;
  agentPlan: string;
  /** The Radar Actions module that already does this, if any. */
  built?: ModuleKey;
}

export const GROUPS: TaskGroup[] = [
  { id: "listings", name: "Marketplaces and listings", summary: "Get listed on Salesforce AppExchange (not listed yet), Zoho and HubSpot marketplaces, Product Hunt, the Chrome Web Store and 50+ software directories." },
  { id: "reviews", name: "Reviews", summary: "Get more real reviews for the Chrome plugin and on G2, Capterra, TrustRadius and about 20 other review sites." },
  { id: "outreach", name: "Outreach", summary: "Reach YC and accelerator startups, users of Lusha, Hunter and LeadIQ, recruiters, conference and consulting firms, and sales titles on LinkedIn." },
  { id: "seo", name: "SEO and site health", summary: "Track Ahrefs keywords, fix pages that keep getting indexed and deindexed, and grow automated pages the way RocketReach does." },
  { id: "mentions", name: "Web mentions and links", summary: "Get mentioned on the pages that rank for 100 buyer keywords, and win links from the sites that link to competitors." },
  { id: "communities", name: "Communities", summary: "Help people on Reddit and Quora, plus Slack, Discord, Telegram and LinkedIn groups, and run webinars." },
  { id: "social", name: "Social and content", summary: "Keep Twitter, Facebook, YouTube and LinkedIn active, promote the blog and write comparison pages." },
];

export const TRIAGE: TriageRow[] = [
  // Marketplaces and listings
  {
    group: "listings",
    task: "List on Salesforce AppExchange",
    status: "Do now",
    priority: "High",
    recommendation: "AeroLeads isn't listed. Apply as a partner and start the security review now: it takes weeks, and Salesforce buyers search there first.",
    accounts: "Salesforce Partner Community",
    agentAccess: "Read access to aeroleads.com and the product docs",
    agentPlan: "Draft the listing (description, features, screenshots list) from aeroleads.com facts and track each review step in a checklist. A person submits and answers Salesforce.",
  },
  {
    group: "listings",
    task: "List in AI app and MCP directories (Claude, ChatGPT apps, MCP lists)",
    status: "Do now",
    priority: "Medium",
    recommendation: "First check whether AeroLeads has an MCP server or an app for ChatGPT or Claude: the aeroleads.com pages fetched don't say so. If it does, list it where people find AI tools, the most direct way to be named by AI. If not, consider building one later.",
    accounts: "Each directory's publisher account",
    agentAccess: "None beyond the public docs",
    agentPlan: "Find the free directories, check which ones list AeroLeads, draft each submission. A person submits.",
  },
  {
    group: "listings",
    task: "Submit to free software directories",
    status: "Do now",
    priority: "Medium",
    recommendation: "Start with the directories that already rank for competitor searches (the Mention Gaps run lists them), not a generic list of 50.",
    accounts: "A shared marketing login per directory",
    agentAccess: "None",
    agentPlan: "Each week: take directory pages from the Mention Gaps run, check for AeroLeads, draft the listing. A person submits.",
    built: "mention-gaps",
  },
  {
    group: "listings",
    task: "Zoho and HubSpot marketplaces, Product Hunt relaunch",
    status: "Later",
    priority: "Medium",
    recommendation: "Update the Zoho listing and add HubSpot. Relaunch on Product Hunt only with a real new feature, not the same product again.",
    accounts: "Zoho and HubSpot partner accounts, Product Hunt maker account",
    agentAccess: "None",
    agentPlan: "Draft listing copy and a launch checklist. A person publishes.",
  },
  // Reviews
  {
    group: "reviews",
    task: "Ask happy users for reviews (G2, Chrome Web Store, Capterra)",
    status: "Do now",
    priority: "High",
    recommendation: "Send one short, automatic email to users who exported contacts more than once, asking for an honest review. Never pay for or filter for positive reviews.",
    accounts: "G2 and Capterra vendor accounts, the email tool",
    agentAccess: "Read-only list of active users (no passwords), send access only after approval",
    agentPlan: "Each week: pick users who got value, draft the email with review links, a person approves the batch, the email tool sends it. Count new reviews.",
  },
  {
    group: "reviews",
    task: "Reviews on 20 more review sites",
    status: "Later",
    priority: "Low",
    recommendation: "Focus on the 3 or 4 review sites that appear in Google and AI answers first; the long tail adds little.",
    accounts: "Vendor accounts per site",
    agentAccess: "None",
    agentPlan: "Check which review sites rank for buyer searches, keep the top few on the review email.",
  },
  // Outreach
  {
    group: "outreach",
    task: "Email users of Lusha, Hunter and LeadIQ, YC startups, recruiters, consulting and event firms",
    status: "Later",
    priority: "Medium",
    recommendation: "Worth testing in small, personal batches with AeroLeads' own data, an unsubscribe link and US anti-spam rules. Measure replies before scaling.",
    accounts: "A separate sending domain, the email tool",
    agentAccess: "AeroLeads search API for list building, draft-only access to the email tool",
    agentPlan: "Build a list of 50, write one personal line per person from public info, a person approves and sends, track replies by segment.",
  },
  {
    group: "outreach",
    task: "Many LinkedIn accounts, separate browsers and IPs to avoid blocks",
    status: "Skip",
    priority: "Low",
    recommendation: "LinkedIn bans this and it puts the real accounts at risk. Instead, a few real people post useful content and message a small number of good leads.",
    accounts: "",
    agentAccess: "",
    agentPlan: "",
  },
  // SEO and site health
  {
    group: "seo",
    task: "Let crawlers read the generated pages (Cloudflare bot challenge)",
    status: "Do now",
    priority: "High",
    recommendation: "Check Cloudflare's bot settings: verified search and AI crawlers should get the page, not a challenge. Then confirm in Search Console crawl stats.",
    accounts: "Cloudflare and Google Search Console (owner)",
    agentAccess: "Read-only Search Console, no Cloudflare write access",
    agentPlan: "Re-run the Index Health audit weekly and compare with Search Console's indexed pages. A person changes Cloudflare settings.",
    built: "index-health",
  },
  {
    group: "seo",
    task: "Pages getting indexed and then deindexed",
    status: "Do now",
    priority: "High",
    recommendation: "Fix crawler access first, then thin and near-duplicate templates. Google drops pages it can't read or sees as copies.",
    accounts: "Google Search Console",
    agentAccess: "Read-only Search Console",
    agentPlan: "Each week: export the indexing report, match dropped URLs to audit issues, list the template fixes for a developer.",
    built: "index-health",
  },
  {
    group: "seo",
    task: "More automated pages like RocketReach; Ahrefs keyword tracking",
    status: "Later",
    priority: "Medium",
    recommendation: "Don't add more generated pages until the existing ones can be crawled and stay indexed. Track Ahrefs positions once that's fixed.",
    accounts: "Ahrefs",
    agentAccess: "Ahrefs API (read)",
    agentPlan: "Monthly: report keyword positions and which page types gain or lose.",
  },
  // Web mentions and links
  {
    group: "mentions",
    task: "Get added to the pages that rank for buyer keywords",
    status: "Do now",
    priority: "High",
    recommendation: "These are the lists buyers and AI models read. Pitch the independent ones first with a short, honest email.",
    accounts: "A real outreach mailbox",
    agentAccess: "Draft-only email",
    agentPlan: "Each week: run Mention Gaps, review the top drafts, a person sends 5 to 10 and logs replies.",
    built: "mention-gaps",
  },
  {
    group: "mentions",
    task: "Links from sites that link to competitors (100 keywords, 1,000 results deep)",
    status: "Later",
    priority: "Medium",
    recommendation: "Needs Ahrefs backlink data. Start once the free version above shows which kinds of sites say yes.",
    accounts: "Ahrefs",
    agentAccess: "Ahrefs API (read)",
    agentPlan: "Pull competitor backlinks, keep editorial pages, check them for AeroLeads the same way, add to the weekly pitch list.",
  },
  {
    group: "mentions",
    task: "Pay for links or mentions ($30 per link)",
    status: "Skip",
    priority: "Low",
    recommendation: "Google penalizes paid links and a penalty would hurt every page. Instead offer something real: a free plan for the author to test, data for their article, or a guest post.",
    accounts: "",
    agentAccess: "",
    agentPlan: "",
  },
  {
    group: "mentions",
    task: "Wikipedia page",
    status: "Skip",
    priority: "Low",
    recommendation: "Wikipedia removes pages written by the company. Earn press coverage first; an independent editor may write one later.",
    accounts: "",
    agentAccess: "",
    agentPlan: "",
  },
  // Communities
  {
    group: "communities",
    task: "Answer Reddit and Quora threads asking for email finders",
    status: "Do now",
    priority: "High",
    recommendation: "Reply to 3 to 5 recent threads a day from one real account, always with a disclosure, only where AeroLeads truly fits.",
    accounts: "One real Reddit account and one Quora profile",
    agentAccess: "None: the tool uses search results only",
    agentPlan: "Each week: run Community Radar, a person reads each thread, edits the draft and posts by hand. Track clicks with UTM links.",
    built: "community",
  },
  {
    group: "communities",
    task: "Quora questions and upvotes from other accounts",
    status: "Skip",
    priority: "Low",
    recommendation: "Quora and Reddit ban fake accounts and vote rings, and readers stop trusting the brand. Instead write the best honest answer and let it earn its place.",
    accounts: "",
    agentAccess: "",
    agentPlan: "",
  },
  {
    group: "communities",
    task: "Slack, Discord and Telegram sales groups; webinars",
    status: "Later",
    priority: "Low",
    recommendation: "Join two or three active sales groups and help there; run a webinar once there's a customer to co-host it.",
    accounts: "Personal community accounts",
    agentAccess: "None",
    agentPlan: "Suggest weekly discussion topics from the Community Radar threads.",
  },
  // Social and content
  {
    group: "social",
    task: "Comparison pages (AeroLeads vs Apollo, Lusha, ZoomInfo)",
    status: "Do now",
    priority: "Medium",
    recommendation: "Pages for Apollo, ZoomInfo and Lusha already exist on aeroleads.com/compare, and several pitch drafts quote them. Add the competitors that come up most in the gap lists and keep prices current.",
    accounts: "Website CMS",
    agentAccess: "Draft access to the CMS",
    agentPlan: "Monthly: list the competitors named most in Mention Gaps, Community and Content, start from the Content Engine's comparison outline, a person reviews.",
  },
  {
    group: "social",
    task: "Paid LinkedIn posts from people with big networks",
    status: "Skip",
    priority: "Low",
    recommendation: "Undisclosed paid posts break LinkedIn's rules and US ad disclosure rules. Instead, team members share useful posts, and paid posts are marked as sponsored.",
    accounts: "",
    agentAccess: "",
    agentPlan: "",
  },
  {
    group: "social",
    task: "Daily posts on LinkedIn, YouTube and the blog",
    status: "Do now",
    priority: "Medium",
    recommendation: "Post less, but better: one or two posts a day at most, each answering a question buyers are asking right now, reused across channels.",
    accounts: "Company LinkedIn and YouTube accounts, the blog CMS",
    agentAccess: "None: drafts only, a person publishes",
    agentPlan: "Daily: the Content Engine picks the 5 best topics from Google, YouTube, Reddit and the radar, drafts 4 formats each, a person approves and publishes, and results feed the next run.",
    built: "content",
  },
];

export const MODULES: Record<ModuleKey, { name: string; href: string }> = {
  "index-health": { name: "Index health", href: "/actions/index-health" },
  "mention-gaps": { name: "Mention gaps", href: "/actions/mention-gaps" },
  community: { name: "Community", href: "/actions/community" },
  content: { name: "Content", href: "/actions/content" },
};

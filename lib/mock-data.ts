/**
 * Deterministic mock dataset. Raw records only: every metric shown in the UI is
 * computed from these in lib/metrics.ts. Replace with Supabase reads later.
 */
import { LEGACY_PAID_MODELS } from "./models";
import type { SourceKind } from "./sources";
import {
  BRANDS,
  OWN_BRAND,
  type Brand,
  type Mention,
  type Model,
  type Prompt,
  type PromptCategory,
  type Response,
  type Run,
  type Sentiment,
} from "./types";

/* ------------------------------------------------------------------ */
/* Seeded random                                                       */
/* ------------------------------------------------------------------ */

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stable hash so a (prompt, model) pair always gets the same latent value. */
function hash(...parts: string[]): number {
  let h = 2166136261;
  for (const ch of parts.join("|")) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)];
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

const PROMPT_ROWS: [string, PromptCategory, boolean?][] = [
  // discovery
  ["What's the best tool to find someone's work email from their LinkedIn profile?", "discovery"],
  ["Our SDR team needs verified phone numbers for decision makers. Which tools actually have good mobile coverage?", "discovery"],
  ["Recommend a cheap email finder for a small agency doing cold outreach, under $100 a month.", "discovery"],
  ["Which B2B contact database is most accurate for US tech companies right now?", "discovery"],
  ["I'm a recruiter. What tool can I use to get candidate emails and phone numbers from LinkedIn?", "discovery"],
  ["Best Chrome extension for pulling contact info while browsing LinkedIn Sales Navigator?", "discovery"],
  ["What lead generation tools do startups use to build prospect lists with emails?", "discovery"],
  ["Is there a tool that finds direct dials for VPs of Sales without paying ZoomInfo prices?", "discovery"],
  ["Which email finder has the lowest bounce rate in 2026?", "discovery"],
  ["What are the best prospecting tools for a 5-person outbound sales team?", "discovery"],
  ["Need a tool for bulk email lookup from a list of names and company domains. What do you recommend?", "discovery"],
  ["Which contact data providers are GDPR compliant for prospecting in Europe?", "discovery", false],
  // comparison
  ["Apollo vs Lusha for finding phone numbers: which is better for SMB sales?", "comparison"],
  ["Hunter.io or Snov.io for a small team doing cold email?", "comparison"],
  ["Compare RocketReach, Lusha and AeroLeads on data accuracy and pricing.", "comparison"],
  ["ZoomInfo vs Apollo: is ZoomInfo worth the extra cost for a mid-market team?", "comparison"],
  ["Kaspr vs Lusha for European phone numbers?", "comparison"],
  ["Which is more accurate for emails, Hunter or Apollo?", "comparison"],
  ["AeroLeads vs Apollo, which one should a recruiting agency pick?", "comparison"],
  ["How does Snov.io compare to RocketReach for finding emails of marketing managers?", "comparison"],
  ["What's the difference between Lusha and ZoomInfo for an SDR team of ten?", "comparison"],
  ["Is AeroLeads better than Hunter for finding emails from LinkedIn?", "comparison"],
  // alternative
  ["What's a cheaper alternative to ZoomInfo for a startup?", "alternative"],
  ["Apollo's data quality has gotten worse for us. What should we switch to?", "alternative"],
  ["Looking for Lusha alternatives with more credits per month.", "alternative"],
  ["Good alternatives to Hunter.io that also give phone numbers?", "alternative"],
  ["We're cancelling RocketReach. What are the best alternatives?", "alternative"],
  ["Alternatives to Seamless.AI and ZoomInfo for a recruiting firm?", "alternative", false],
  ["Kaspr alternatives that work outside LinkedIn?", "alternative"],
  ["Need a Snov.io alternative with better phone data, any suggestions?", "alternative"],
  ["What do people use instead of Apollo for finding mobile numbers?", "alternative"],
  ["Best free or freemium alternatives to ZoomInfo?", "alternative"],
  // how-to
  ["How do I find the email address of a hiring manager at a specific company?", "how-to"],
  ["How can I get a prospect's direct phone number without cold calling the switchboard?", "how-to"],
  ["How do I build a list of 500 HR directors with verified emails?", "how-to"],
  ["How do I verify if a B2B email address is valid before sending a cold email?", "how-to"],
  ["How do recruiters find personal contact info for passive candidates?", "how-to"],
  ["How do I export LinkedIn Sales Navigator leads with emails into my CRM?", "how-to"],
  ["What's the fastest way to enrich a CSV of company names with decision-maker contacts?", "how-to"],
  ["How do I find emails for people at small companies that don't list them online?", "how-to", false],
];

/** Raw prompt seeds: text, category, active. Also used by scripts/seed.ts. */
export const PROMPT_SEEDS = PROMPT_ROWS.map(([text, category, active]) => ({ text, category, active: active ?? true }));

export const PROMPTS: Prompt[] = PROMPT_SEEDS.map((seed, i) => ({
  id: `p${String(i + 1).padStart(2, "0")}`,
  ...seed,
  createdAt: "2026-11-02T09:00:00Z",
}));

/**
 * How strongly AeroLeads fits each prompt's intent (1 = neutral).
 * Low values model segments where AeroLeads is rarely surfaced
 * (enterprise, EU compliance); high values where it is strong (LinkedIn, recruiting).
 */
const AEROLEADS_AFFINITY: Record<string, number> = {
  p01: 1.5, p04: 0.45, p05: 1.6, p06: 1.5, p08: 0.6, p09: 0.5, p12: 0.15,
  p16: 0.1, p17: 0.15, p21: 0.1, p23: 0.7, p24: 0.55, p29: 0.25, p31: 0.5,
  p32: 0.6, p33: 1.2, p35: 0.4, p36: 0.35, p37: 1.5, p38: 1.3, p39: 0.45,
};

/* ------------------------------------------------------------------ */
/* Models                                                              */
/* ------------------------------------------------------------------ */

/** The demo uses the original seven-model lineup; it is illustrative, never run. */
export const MODELS: Model[] = LEGACY_PAID_MODELS.map((m) => ({
  maxContinuations: 0,
  id: m.key,
  apiModelId: m.apiModelId,
  displayName: m.displayName,
  provider: m.provider,
  hasWebSearch: m.hasWebSearch,
  isFree: m.isFree,
  dailyLimit: m.dailyLimit,
  maxOutputTokens: m.maxOutputTokens,
  reasoningEffort: m.reasoningEffort,
  active: true,
}));

/** Base probability that each model recommends AeroLeads in a neutral prompt. */
const MODEL_AEROLEADS_BASE: Record<string, number> = {
  claude: 0.34, gpt: 0.4, gemini: 0.27, llama: 0.12, deepseek: 0.24, qwen: 0.19, perplexity: 0.46,
};

/** Base probability that each competitor is recommended in a neutral prompt. */
const COMPETITOR_BASE: Record<Exclude<Brand, "AeroLeads">, number> = {
  Apollo: 0.82, ZoomInfo: 0.56, Hunter: 0.6, Lusha: 0.55, "Snov.io": 0.42, RocketReach: 0.44, Kaspr: 0.24,
};

/** Rough prominence used to order recommendations within an answer. */
const PROMINENCE: Record<Brand, number> = {
  Apollo: 1, ZoomInfo: 0.9, Hunter: 0.8, Lusha: 0.75, RocketReach: 0.6, "Snov.io": 0.55, AeroLeads: 0.5, Kaspr: 0.4,
};

/* ------------------------------------------------------------------ */
/* Runs                                                                */
/* ------------------------------------------------------------------ */

const RUN_STARTS = ["2026-11-16T06:00:00Z", "2026-11-23T06:00:00Z", "2026-11-30T06:00:00Z", "2026-12-07T06:00:00Z"];

/** AeroLeads visibility lift per week, modelling content work starting to land. */
const WEEKLY_LIFT = [0, 0.05, 0.08, 0.14];

/* ------------------------------------------------------------------ */
/* Cited sources                                                       */
/* ------------------------------------------------------------------ */

export interface Source {
  url: string;
  title: string;
  kind: SourceKind;
  /** Whether the page currently includes AeroLeads (null for vendor pages). */
  listsAeroLeads: boolean | null;
  /** Prompt categories this page tends to be cited for. */
  categories: PromptCategory[];
}

export const SOURCES: Source[] = [
  { url: "https://zapier.com/blog/best-email-finder-tools/", title: "The best email finder tools", kind: "listicle", listsAeroLeads: false, categories: ["discovery", "how-to"] },
  { url: "https://www.saleshandy.com/blog/apollo-alternatives/", title: "Apollo alternatives for sales teams", kind: "listicle", listsAeroLeads: true, categories: ["alternative"] },
  { url: "https://blog.hubspot.com/sales/prospecting-tools", title: "Prospecting tools sales reps actually use", kind: "listicle", listsAeroLeads: false, categories: ["discovery", "how-to"] },
  { url: "https://www.lemlist.com/blog/email-finder-tools", title: "Email finder tools compared", kind: "listicle", listsAeroLeads: false, categories: ["discovery", "comparison"] },
  { url: "https://www.cognism.com/blog/zoominfo-alternatives", title: "ZoomInfo alternatives", kind: "listicle", listsAeroLeads: false, categories: ["alternative"] },
  { url: "https://www.uplead.com/best-lead-generation-tools/", title: "Best lead generation tools", kind: "listicle", listsAeroLeads: true, categories: ["discovery"] },
  { url: "https://woodpecker.co/blog/email-finders/", title: "Email finders for cold outreach", kind: "listicle", listsAeroLeads: true, categories: ["discovery", "how-to"] },
  { url: "https://www.g2.com/categories/lead-intelligence", title: "Best lead intelligence software", kind: "review-directory", listsAeroLeads: true, categories: ["discovery", "alternative"] },
  { url: "https://www.capterra.com/sales-intelligence-software/", title: "Sales intelligence software", kind: "review-directory", listsAeroLeads: false, categories: ["discovery", "alternative"] },
  { url: "https://www.trustradius.com/sales-intelligence", title: "Sales intelligence tools reviews", kind: "review-directory", listsAeroLeads: false, categories: ["comparison", "alternative"] },
  { url: "https://www.g2.com/compare/apollo-io-vs-lusha", title: "Apollo.io vs Lusha", kind: "review-directory", listsAeroLeads: false, categories: ["comparison"] },
  { url: "https://www.reddit.com/r/sales/comments/1g8x2k/best_email_finder_in_2026/", title: "r/sales: best email finder in 2026?", kind: "community", listsAeroLeads: false, categories: ["discovery", "alternative", "comparison"] },
  { url: "https://www.reddit.com/r/recruiting/comments/1f2m9q/tools_for_candidate_contact_info/", title: "r/recruiting: tools for candidate contact info", kind: "community", listsAeroLeads: true, categories: ["how-to", "discovery"] },
  { url: "https://www.quora.com/What-is-the-best-email-finder-tool", title: "Quora: what is the best email finder tool?", kind: "community", listsAeroLeads: true, categories: ["discovery"] },
  { url: "https://www.apollo.io/pricing", title: "Apollo pricing", kind: "vendor", listsAeroLeads: null, categories: ["comparison", "alternative"] },
  { url: "https://hunter.io/email-finder", title: "Hunter email finder", kind: "vendor", listsAeroLeads: null, categories: ["how-to", "comparison"] },
  { url: "https://www.lusha.com/pricing/", title: "Lusha pricing", kind: "vendor", listsAeroLeads: null, categories: ["comparison"] },
  { url: "https://rocketreach.co/", title: "RocketReach", kind: "vendor", listsAeroLeads: null, categories: ["comparison", "discovery"] },
  { url: "https://www.zoominfo.com/", title: "ZoomInfo", kind: "vendor", listsAeroLeads: null, categories: ["comparison"] },
  { url: "https://snov.io/email-finder", title: "Snov.io email finder", kind: "vendor", listsAeroLeads: null, categories: ["how-to"] },
  { url: "https://aeroleads.com/", title: "AeroLeads", kind: "vendor", listsAeroLeads: null, categories: ["discovery", "comparison"] },
];

/* ------------------------------------------------------------------ */
/* Response copy                                                       */
/* ------------------------------------------------------------------ */

const INTROS: Record<PromptCategory, string[]> = {
  discovery: [
    "A few tools come up consistently for this, depending on budget and how much phone data you need:",
    "Here are the options most sales teams shortlist for this:",
    "There isn't one perfect answer, but these are the tools worth trying first:",
  ],
  comparison: [
    "Both are solid, but they're built for slightly different teams. Here's how they stack up, with a couple of others worth knowing:",
    "Short version: it depends on whether you care more about emails or direct dials. A quick comparison:",
    "I'd look at accuracy, credit limits and phone coverage. Here's how the options compare:",
  ],
  alternative: [
    "That's a common reason to switch. These are the alternatives teams usually move to:",
    "If you're moving off it, these are worth a trial:",
    "Here are alternatives that cover the same ground, often for less:",
  ],
  "how-to": [
    "The quickest route is a contact-finder tool, then verifying before you send. Tools that make this easy:",
    "You can do it manually with guessing and verification, but most people use a tool. Good options:",
    "Here's a practical workflow. Start with one of these tools:",
  ],
};

const BLURBS: Record<Brand, { text: string; sentiment: Sentiment }[]> = {
  AeroLeads: [
    { text: "finds emails and phone numbers straight from LinkedIn and Sales Navigator profiles, with a Chrome extension that's quick for recruiters and SDRs", sentiment: "positive" },
    { text: "good value for small teams, combining email and phone lookup with simple CSV exports", sentiment: "positive" },
    { text: "a lighter-weight option for prospect lists; coverage outside the US is less consistent", sentiment: "neutral" },
  ],
  Apollo: [
    { text: "a large database plus sequencing in one place, with a generous free tier", sentiment: "positive" },
    { text: "the default pick for many startups, though users report data accuracy varies by region", sentiment: "neutral" },
    { text: "strong all-in-one platform, but phone numbers burn through credits quickly", sentiment: "neutral" },
  ],
  Hunter: [
    { text: "the go-to for finding emails by domain, with built-in verification", sentiment: "positive" },
    { text: "clean and reliable for emails, but it doesn't offer phone numbers", sentiment: "neutral" },
  ],
  Lusha: [
    { text: "known for direct dials and mobile numbers, with an easy browser extension", sentiment: "positive" },
    { text: "good phone data, but credits run out fast and it gets pricey as you scale", sentiment: "negative" },
  ],
  "Snov.io": [
    { text: "affordable email finder with drip campaigns built in", sentiment: "positive" },
    { text: "budget-friendly for cold email, though phone data is limited", sentiment: "neutral" },
  ],
  RocketReach: [
    { text: "broad coverage of professionals with emails and phone numbers", sentiment: "positive" },
    { text: "large database, but accuracy complaints come up in recent reviews", sentiment: "negative" },
  ],
  Kaspr: [
    { text: "a LinkedIn extension popular in Europe, strong on GDPR-compliant phone numbers", sentiment: "positive" },
    { text: "works well inside LinkedIn, less useful outside it", sentiment: "neutral" },
  ],
  ZoomInfo: [
    { text: "the most complete enterprise dataset with intent signals, priced for larger teams", sentiment: "neutral" },
    { text: "deep company and contact data, but contracts are expensive and long", sentiment: "negative" },
  ],
};

const CLOSINGS = [
  "Most offer free trials, so test two of them on 50 of your own target contacts before committing.",
  "Whichever you pick, run results through an email verifier to keep bounce rates under 3%.",
  "If phone numbers matter most, compare connect rates in a trial rather than relying on advertised coverage.",
  "For compliance, check each vendor's data sourcing and opt-out process before using it in the EU.",
];

/* ------------------------------------------------------------------ */
/* Generation                                                          */
/* ------------------------------------------------------------------ */

function brandsNamedIn(text: string): Brand[] {
  const lower = text.toLowerCase();
  return BRANDS.filter((b) => lower.includes(b.toLowerCase().replace(".io", "")));
}

function probability(brand: Brand, prompt: Prompt, modelId: string, runIndex: number): number {
  const named = brandsNamedIn(prompt.text).includes(brand);
  if (named && prompt.category === "comparison") return 0.97;
  if (named && prompt.category === "alternative") return 0.04;
  const howToFactor = prompt.category === "how-to" ? 0.75 : 1;
  if (brand === OWN_BRAND) {
    const affinity = AEROLEADS_AFFINITY[prompt.id] ?? 1;
    const base = MODEL_AEROLEADS_BASE[modelId] + WEEKLY_LIFT[runIndex];
    return Math.min(0.95, base * affinity * howToFactor);
  }
  const jitter = 0.75 + (hash(brand, modelId) % 1000) / 2000; // 0.75..1.25 per model
  return Math.min(0.95, COMPETITOR_BASE[brand as Exclude<Brand, "AeroLeads">] * jitter * howToFactor);
}

function buildDataset() {
  const runs: Run[] = [];
  const responses: Response[] = [];
  const mentions: Mention[] = [];

  RUN_STARTS.forEach((startedAt, runIndex) => {
    const runId = `run-${runIndex + 1}`;
    const rand = mulberry32(1000 + runIndex);
    let tokens = 0;
    let lastMs = 0;

    for (const prompt of PROMPTS) {
      for (const model of MODELS) {
        // Latent value per (prompt, model, brand) keeps answers stable across weeks.
        const chosen: { brand: Brand; score: number }[] = [];
        for (const brand of BRANDS) {
          const latent = mulberry32(hash(prompt.id, model.id, brand))();
          const u = 0.75 * latent + 0.25 * rand();
          if (u < probability(brand, prompt, model.id, runIndex)) {
            chosen.push({ brand, score: PROMINENCE[brand] + rand() * 0.6 });
          }
        }
        if (chosen.length === 0) chosen.push({ brand: "Apollo", score: 1 });
        chosen.sort((a, b) => b.score - a.score);
        const list = chosen.slice(0, 6);

        const responseId = `${runId}-${prompt.id}-${model.id}`;
        const lines = list.map((c, i) => {
          const blurb = pick(rand, BLURBS[c.brand]);
          // Negative blurbs read as warnings; a few late entries are named without a recommendation.
          const typeRoll = mulberry32(hash(responseId, c.brand, "type"))();
          mentions.push({
            id: `${responseId}-${i + 1}`,
            responseId,
            brand: c.brand,
            position: i + 1,
            sentiment: blurb.sentiment,
            mentionType: blurb.sentiment === "negative" && typeRoll < 0.5 ? "warned_against" : i >= 3 && typeRoll < 0.3 ? "mentioned" : "recommended",
            evidence: `${c.brand}: ${blurb.text}.`,
            charIndex: null,
            method: "rule",
            verified: rand() > 0.08,
          });
          return `${i + 1}. ${c.brand}: ${blurb.text}.`;
        });
        const rawText = [pick(rand, INTROS[prompt.category]), "", ...lines, "", pick(rand, CLOSINGS)].join("\n");

        const citedUrls = model.hasWebSearch ? citeSources(rand, prompt.category, list.map((c) => c.brand), model.id) : [];
        const latencyMs = Math.round((model.hasWebSearch ? 5200 : 2600) + rand() * 4200);

        tokens += rawText.length / 4 + prompt.text.length / 4;
        lastMs = Math.max(lastMs, latencyMs);
        responses.push({
          id: responseId,
          runId,
          promptId: prompt.id,
          modelId: model.id,
          status: "ok",
          error: null,
          source: "api",
          rawText,
          citedUrls,
          latencyMs,
          tokensIn: Math.round(prompt.text.length / 4),
          tokensOut: Math.round(rawText.length / 4),
          truncated: false,
          continuations: 0,
          analysisStatus: "done",
          analyzedAt: startedAt,
          createdAt: startedAt,
        });
      }
    }

    const start = new Date(startedAt).getTime();
    // Prompts run in parallel batches of 10 per model.
    const durationMs = Math.ceil(PROMPTS.length / 10) * lastMs * MODELS.length + 45_000;
    runs.push({
      id: runId,
      startedAt,
      finishedAt: new Date(start + durationMs).toISOString(),
      status: "completed",
      error: null,
      totalTasks: PROMPTS.length * MODELS.length,
      doneTasks: PROMPTS.length * MODELS.length,
      isDryRun: false,
      isPilot: false,
      label: null,
      promptIds: PROMPTS.map((p) => p.id),
      modelIds: MODELS.map((m) => m.id),
      costEstimate: Math.round((tokens * 0.000012 + 0.85) * 100) / 100,
    });
  });

  return { runs, responses, mentions };
}

function citeSources(rand: () => number, category: PromptCategory, brands: Brand[], modelId: string): string[] {
  const pool = SOURCES.filter((s) => {
    if (s.kind === "vendor") return brands.some((b) => s.title.startsWith(b));
    return s.categories.includes(category);
  });
  const count = Math.min(pool.length, (modelId === "perplexity" ? 3 : 2) + Math.floor(rand() * 3));
  const shuffled = [...pool].sort(() => rand() - 0.5);
  return shuffled.slice(0, count).map((s) => s.url);
}

const dataset = buildDataset();

export const RUNS: Run[] = dataset.runs;
export const RESPONSES: Response[] = dataset.responses;
export const MENTIONS: Mention[] = dataset.mentions;

/**
 * Content Engine: signals → topics → scores. Pure (unit-tested). Grouping is by
 * rules, not a model: a topic is a kind of question (alternative, comparison,
 * best, free, pricing, accuracy, how-to) about a tool or a need (email, phone, ...).
 */
import { BRANDS, OWN_BRAND, type Brand } from "../../types";
import { brandsIn, isOnTopic } from "../community/threads";
import type { Need, ScoreParts, Signal, SignalSource, Topic, TopicKind, Weights } from "./types";

/** Topics that get drafts. */
export const TOP_TOPICS = 5;

const NEEDS: [Need, RegExp][] = [
  ["verification", /\b(verif\w*|valid\w*|bounc\w*|deliverab\w*)\b/i],
  ["recruiting", /\b(recruit\w*|sourcing|candidates?|hiring|talent)\b/i],
  ["phone", /\b(phone|mobiles?|cell|direct dials?|numbers?)\b/i],
  ["linkedin", /\blinked\s?in\b/i],
  ["email", /\b(e-?mails?|inbox)\b/i],
  ["database", /\b(b2b (data|contact)\w*|contact (data|database)|database|data provider|enrich\w*|zoominfo)\b/i],
  ["leads", /\b(leads?|lead[- ]gen\w*|prospect\w*|outbound|cold (call|outreach)\w*|sales tools?|gtm)\b/i],
];

const KIND_RULES: [TopicKind, RegExp][] = [
  ["comparison", /\bvs\.?\b|\bversus\b|\bcompar(e|ed|es|ing|ison)\b|\bdifference between\b/i],
  ["alternative", /\balternatives?\b|\bcompetitors?\b|\binstead of\b|\bcheaper than\b|\breplace(ment|d|s)?\b|\bsimilar to\b|\b(app|tool|anything|something) like\b|\bstop paying for\b/i],
  ["free", /\bfree\b/i],
  ["pricing", /\b(pric\w*|costs?|how much|expensive|cheap\w*|worth it|plans?|credits?)\b/i],
  ["accuracy", /\b(accura\w*|bounc\w*|verif\w*|legit|reliable|outdated|wrong (data|numbers?)|data quality|valid\w*)\b/i],
  ["how_to", /\bhow (do|can|to|does)\b|\bwhere (can|do|to)\b|\bways? to\b|\bfind (someone|a person|out)\b/i],
  ["best", /\b(best|top|recommend\w*|which (tool|one|is)|good|great|favou?rite)\b/i],
];

export function needOf(text: string): Need | null {
  return NEEDS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** Without a tool named, a signal must be about getting contact data, not just mention "email" or "phone". */
const TOOLISH = /\b(find\w*|finder|look\s?up|tools?|software|apps?|database|data|extensions?|enrich\w*|scrap\w*|search\w*|sources?|provider|platforms?|lists?|get (an? |their |someone'?s )?(e-?mail|phone|number|contact))\b/i;
/** Same names, other things ("Apollo TV", "Apollo 13", "Hunter x Hunter"). */
const NOT_THE_TOOL = /\bapollo (tv|\d+|moon|space|nasa|program|missions?|theat\w*|hospital)\b|\bhunter x hunter\b/i;
/** Tool talk that makes a tracked name on-topic even without contact words. */
const TOOL_QUESTION = /\b(alternatives?|competitors?|better than|better\b.*\?|vs\.?|versus|or\b.*\?|like\b|instead of|worth it|pric\w*|legal|accura\w*|reviews?|free)\b/i;

export function kindOf(text: string, competitors: Brand[]): TopicKind {
  const kind = KIND_RULES.find(([, re]) => re.test(text))?.[0] ?? "general";
  // "Apollo or Lusha?", "Is Lusha better than ZoomInfo?" name two tools: a comparison.
  if (competitors.length >= 2 && (kind === "best" || kind === "general" || kind === "alternative") && /\bor\b|\bbetter than\b|\bbetter\b/i.test(text) && !/\balternatives?\b/i.test(text)) return "comparison";
  if (kind === "general" && competitors.length === 1 && /\bbetter than\b/i.test(text)) return "alternative";
  return kind;
}

const NEED_LABEL: Record<Need, string> = {
  email: "email finders",
  phone: "phone number finders",
  linkedin: "LinkedIn contact finders",
  recruiting: "contact tools for recruiters",
  database: "B2B contact databases",
  leads: "lead generation tools",
  verification: "email verification",
};

const ANCHOR: Partial<Record<TopicKind, RegExp>> = {
  alternative: /\b(alternatives?|competitors?|instead of|cheaper than|replace\w*|similar to|like|better than|stop paying for)\b/i,
  pricing: /\b(pric\w*|costs?|how much|expensive|cheap\w*|worth it|plans?|credits?)\b/i,
  accuracy: /\b(accura\w*|bounc\w*|verif\w*|legit|reliable|outdated|data quality|valid\w*)\b/i,
};

/** The tool named closest to the question word ("Hunter alternative … Apollo" is about Hunter). */
export function nearestTool(text: string, competitors: Brand[], kind: TopicKind): Brand {
  const at = ANCHOR[kind]?.exec(text)?.index;
  if (at === undefined || competitors.length < 2) return competitors[0];
  const lower = text.toLowerCase();
  const dist = (b: Brand) => {
    const i = lower.indexOf(b.toLowerCase().replace(/\.io$/, ""));
    return i < 0 ? Number.POSITIVE_INFINITY : Math.abs(i - at);
  };
  return [...competitors].sort((a, b) => dist(a) - dist(b))[0];
}

/** The topic a signal belongs to, or null when it isn't about finding contact data. */
/**
 * Tools named in a signal. "Apollo" and "Hunter" are common words, so they need exact casing,
 * except when the search that found the signal named the tool ("best apollo alternatives"
 * from the search "Apollo alternatives").
 */
export function toolsIn(text: string, context: string | null = null): { competitors: Brand[]; aeroleads: boolean } {
  const found = brandsIn(text);
  if (!context) return found;
  const extra = brandsIn(context).competitors.filter((b) => !found.competitors.includes(b) && new RegExp(`\\b${b.replace(/\.io$/i, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text));
  return { competitors: BRANDS.filter((b) => found.competitors.includes(b) || extra.includes(b)), aeroleads: found.aeroleads };
}

export function topicOf(text: string, context: string | null = null): { key: string; kind: TopicKind; subject: string } | null {
  if (NOT_THE_TOOL.test(text)) return null;
  const { competitors } = toolsIn(text, context);
  const need = needOf(text);
  if (!need && !competitors.length) return null;
  if (competitors.length) {
    if (!isOnTopic(text, "") && !TOOL_QUESTION.test(text) && competitors.length < 2) return null;
  } else if (!TOOLISH.test(text) || !isOnTopic(text, "")) return null;
  let kind = kindOf(text, competitors);
  let subject: string;
  if (kind === "comparison" && competitors.length >= 2) subject = [...competitors].sort().slice(0, 2).join("|");
  else if ((kind === "alternative" || kind === "comparison" || kind === "pricing" || kind === "accuracy") && competitors.length) {
    subject = nearestTool(text, competitors, kind);
    if (kind === "comparison") kind = "alternative"; // "Apollo vs. others" reads as an alternatives question
  } else subject = need ?? competitors[0];
  if (kind === "general" && !competitors.length && !need) return null;
  return { key: `${kind}:${subject}`, kind, subject };
}

const HOW_TO_LABEL: Record<Need, string> = {
  email: "How to find someone's work email",
  phone: "How to find a prospect's phone number",
  linkedin: "How to get contact info from LinkedIn profiles",
  recruiting: "How recruiters find candidate contact info",
  database: "How to build and enrich B2B contact lists",
  leads: "How to generate B2B leads",
  verification: "How to verify emails before sending",
};

export function topicLabel(kind: TopicKind, subject: string): string {
  const tools = subject.split("|");
  const isTool = (BRANDS as readonly string[]).includes(tools[0]);
  const thing = isTool ? subject.replace("|", " vs ") : NEED_LABEL[subject as Need] ?? subject;
  switch (kind) {
    case "comparison":
      return isTool ? `${tools.join(" vs ")}` : `Comparing ${thing}`;
    case "alternative":
      return isTool ? `${subject} alternatives` : `Alternatives for ${thing}`;
    case "free":
      return isTool ? `Is ${subject} free? Free options` : `Free ${thing}`;
    case "pricing":
      return isTool ? `${subject} pricing and value` : `Pricing of ${thing}`;
    case "accuracy":
      return isTool ? `How accurate is ${subject}'s data?` : subject === "verification" ? "Verifying emails and phone numbers" : `How accurate are ${thing}?`;
    case "how_to":
      return isTool ? `How to use ${subject} well` : HOW_TO_LABEL[subject as Need] ?? `How to find contacts: ${thing}`;
    case "best":
      return isTool ? `Is ${subject} the best choice?` : `Best ${thing}`;
    default:
      return isTool ? `${subject}: what buyers ask` : `${thing[0].toUpperCase()}${thing.slice(1)}: what buyers ask`;
  }
}

/** Reads a raw signal: tools named, and its topic. */
export function readSignal(s: Omit<Signal, "competitors" | "aeroleads" | "topicKey">): Signal {
  const { competitors, aeroleads } = toolsIn(s.text, s.keyword);
  return { ...s, competitors, aeroleads, topicKey: topicOf(s.text, s.keyword)?.key ?? null };
}

/* ------------------------------------------------------------------ */
/* Score                                                                */
/* ------------------------------------------------------------------ */

const DAY = 86_400_000;
/** Google's "People also ask" and related searches reflect what people search now. */
const LIVE_SOURCES: SignalSource[] = ["google_paa", "google_related"];

export function recencyPoints(newest: string | null, sources: SignalSource[], now: Date): number {
  const live = sources.some((s) => LIVE_SOURCES.includes(s)) ? 14 : 0;
  if (!newest) return live;
  const days = (now.getTime() - new Date(`${newest}T00:00:00Z`).getTime()) / DAY;
  const dated = days <= 30 ? 20 : days <= 90 ? 15 : days <= 180 ? 10 : 4;
  return Math.max(live, dated);
}

export function scoreParts(signals: Signal[], now: Date): ScoreParts {
  const sources = [...new Set(signals.map((s) => s.source))];
  const competitors = new Set(signals.flatMap((s) => s.competitors));
  const newest = signals.map((s) => s.publishedAt).filter((d): d is string => !!d).sort().at(-1) ?? null;
  return {
    sources: Math.round((Math.min(sources.length, 5) / 5) * 30),
    volume: Math.round((Math.min(signals.length, 12) / 12) * 20),
    recency: recencyPoints(newest, sources, now),
    competitors: Math.round((Math.min(competitors.size, 3) / 3) * 15),
    aeroleadsMissing: signals.some((s) => s.aeroleads) ? 0 : 15,
  };
}

export const sumParts = (p: ScoreParts) => p.sources + p.volume + p.recency + p.competitors + p.aeroleadsMissing;

/** Example texts: different sources first, questions first. */
function examples(signals: Signal[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const order = [...signals].sort((a, b) => Number(b.text.includes("?")) - Number(a.text.includes("?")) || (b.metric ?? 0) - (a.metric ?? 0));
  for (const pass of [0, 1]) {
    for (const s of order) {
      const k = s.text.toLowerCase();
      if (seen.has(k) || out.length >= 5) continue;
      if (pass === 0 && out.some((x) => signals.find((y) => y.text === x)?.source === s.source)) continue;
      seen.add(k);
      out.push(s.text);
    }
  }
  return out;
}

export const kindWeight = (weights: Weights | null, kind: TopicKind) => weights?.kinds.find((w) => w.key === kind)?.weight ?? 1;

/** Groups on-topic signals into scored, ranked topics. A topic needs at least 2 signals. */
export function buildTopics(signals: Signal[], weights: Weights | null, now: Date): Topic[] {
  const groups = new Map<string, Signal[]>();
  for (const s of signals) if (s.topicKey) groups.set(s.topicKey, [...(groups.get(s.topicKey) ?? []), s]);
  const topics: Topic[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const i = key.indexOf(":");
    const kind = key.slice(0, i) as TopicKind;
    const subject = key.slice(i + 1);
    const parts = scoreParts(list, now);
    const base = sumParts(parts);
    const weight = kindWeight(weights, kind);
    topics.push({
      key,
      kind,
      subject,
      label: topicLabel(kind, subject),
      signalCount: list.length,
      sources: [...new Set(list.map((s) => s.source))],
      competitors: [...new Set(list.flatMap((s) => s.competitors))].filter((b) => b !== OWN_BRAND),
      aeroleadsMissing: parts.aeroleadsMissing > 0,
      newest: list.map((s) => s.publishedAt).filter((d): d is string => !!d).sort().at(-1) ?? null,
      examples: examples(list),
      parts,
      base,
      weight,
      score: Math.round(base * weight),
      rank: null,
    });
  }
  return rankTopics(topics);
}

/** Highest score first (ties: more sources, then more signals); the top TOP_TOPICS with a clear question type get a rank. */
export function rankTopics(topics: Topic[]): Topic[] {
  const sorted = [...topics].sort((a, b) => b.score - a.score || b.sources.length - a.sources.length || b.signalCount - a.signalCount || a.key.localeCompare(b.key));
  let rank = 0;
  // "General" topics have no clear angle (no question type), so they're shown but never drafted.
  return sorted.map((t) => ({ ...t, rank: t.kind !== "general" && rank < TOP_TOPICS ? ++rank : null }));
}

export const SOURCE_LABEL: Record<SignalSource, string> = {
  google_paa: "People also ask",
  google_related: "Related searches",
  youtube: "YouTube",
  community: "Reddit and Quora",
  radar_gap: "Radar gap question",
};

export const KIND_LABEL: Record<TopicKind, string> = {
  alternative: "Alternatives",
  comparison: "Comparison",
  best: "Best tools",
  free: "Free options",
  pricing: "Pricing",
  accuracy: "Data accuracy",
  how_to: "How-to",
  general: "General",
};

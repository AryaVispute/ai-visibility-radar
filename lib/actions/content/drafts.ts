/**
 * Content Engine drafts: one per top topic and format (LinkedIn post, YouTube
 * title + thumbnail text + 60-second script, blog or comparison outline, Reddit
 * answer with disclosure). A free model writes them from the topic's real signals
 * and AeroLeads facts quoted from aeroleads.com; verifyDraft() rejects anything it
 * can't trace and qualityScore() rates what passes. Pure. Nothing is posted.
 */
import { z } from "zod";
import { BRAND_DEFS } from "../../brands";
import { claimNumbers, DISCLOSURE, numbers, withDisclosure } from "../community/reply";
import type { AeroFact } from "../mention-gaps/types";
import type { DraftFormat, QualityParts, Topic } from "./types";

export const DRAFT_MAX_TOKENS = 900;

interface FieldSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  multiline: boolean;
}

export const FORMAT_SPEC: Record<DraftFormat, { name: string; fields: FieldSpec[]; linkField: string; hookField: string; brief: string }> = {
  linkedin: {
    name: "LinkedIn post",
    fields: [{ key: "post", label: "Post", min: 400, max: 1800, multiline: true }],
    linkField: "post",
    hookField: "post",
    brief: "A LinkedIn post for sales and recruiting people, 90 to 220 words. Open with a one-line hook (a question or a sharp observation), give practical advice in short lines, then one line with the link. Up to 3 hashtags at the end.",
  },
  youtube: {
    name: "YouTube short",
    fields: [
      { key: "title", label: "Title", min: 20, max: 80, multiline: false },
      { key: "thumbnail", label: "Thumbnail text", min: 3, max: 40, multiline: false },
      { key: "script", label: "60-second script", min: 550, max: 1100, multiline: true },
      { key: "description", label: "Description", min: 60, max: 400, multiline: true },
    ],
    linkField: "description",
    hookField: "title",
    brief: "A YouTube video: a title under 70 characters, thumbnail text of at most 6 words, a spoken script of 130 to 170 words (about 60 seconds) that opens with a hook in the first sentence, and a 1 to 3 sentence description that contains the link.",
  },
  blog: {
    name: "Blog or comparison outline",
    fields: [
      { key: "title", label: "Title", min: 20, max: 90, multiline: false },
      { key: "outline", label: "Outline", min: 200, max: 1500, multiline: true },
      { key: "cta", label: "Call to action", min: 40, max: 300, multiline: true },
    ],
    linkField: "cta",
    hookField: "title",
    brief: "A blog post or fair comparison page outline: a search-friendly title, 5 to 9 section headings as lines starting with \"- \" (each with a short note on what it covers), and a one or two sentence call to action that contains the link.",
  },
  reddit: {
    name: "Reddit answer",
    fields: [{ key: "reply", label: "Answer", min: 250, max: 1500, multiline: false }],
    linkField: "reply",
    hookField: "reply",
    brief: `A helpful Reddit answer to someone asking about this topic, 70 to 170 words, plain text. Answer the question first and compare 2 or 3 options fairly; mention AeroLeads in 1 or 2 sentences with the link. The code adds the line "${DISCLOSURE}" at the end.`,
  },
};

export const topicSlug = (key: string) => key.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** utm_source = the channel, utm_campaign = content-engine, utm_content = the topic. */
export function contentUtmLink(format: DraftFormat, topicKey: string): string {
  return `https://aeroleads.com/?utm_source=${format}&utm_medium=content&utm_campaign=content-engine&utm_content=${topicSlug(topicKey)}`;
}

export interface DraftInput {
  topic: Pick<Topic, "key" | "kind" | "label" | "competitors" | "examples">;
  facts: AeroFact[];
}

export function draftPrompt(format: DraftFormat, { topic, facts }: DraftInput): string {
  const spec = FORMAT_SPEC[format];
  const link = contentUtmLink(format, topic.key);
  const shape = Object.fromEntries([...spec.fields.map((f) => [f.key, "..."]), ["fact_ids", ["F1"]]]);
  return [
    `Write a ${spec.name} for AeroLeads, a B2B email and phone finder, on this topic US buyers are asking about now: "${topic.label}".`,
    "",
    "What people actually search, ask or watch (real signals):",
    ...topic.examples.map((e) => `- ${e}`),
    topic.competitors.length ? `Tools they name: ${topic.competitors.join(", ")}` : "No tools named.",
    "",
    `Format: ${spec.brief}`,
    "",
    "Rules:",
    "- Be genuinely useful to the reader first. Plain, confident, specific; no hype words, no emojis, no clickbait.",
    "- Every claim about AeroLeads must come from the facts below. In fact_ids list only the 1 to 6 facts you actually used.",
    "- Don't call AeroLeads the best, #1, leading, cheapest or most accurate unless a fact says so.",
    "- Describe other tools only in general terms; never state their prices, plan limits, data sizes or accuracy.",
    "- No numbers or prices that aren't in a cited fact or in the signals above.",
    `- Include this exact link once, in the ${spec.fields.find((f) => f.key === spec.linkField)!.label.toLowerCase()}: ${link} . No other links, no email addresses.`,
    "",
    "Facts about AeroLeads (quoted from aeroleads.com):",
    ...facts.map((f) => `${f.id}: ${f.text}`),
    "",
    "Reply with ONLY this JSON object (string values; the outline is one string with one line per section):",
    JSON.stringify(shape),
  ].join("\n");
}

export function draftSchema(format: DraftFormat) {
  const fields = Object.fromEntries(FORMAT_SPEC[format].fields.map((f) => [f.key, z.string().trim().min(f.min).max(f.max)]));
  return z.object({ ...fields, fact_ids: z.array(z.string()).max(12) });
}

/** Model output → stored fields: Reddit gets the exact disclosure line (added by code); fact ids copied into text are removed. */
export function normalizeFields(format: DraftFormat, raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of FORMAT_SPEC[format].fields) {
    const v = String(raw[f.key] ?? "").trim();
    const clean = v.replace(/\s*[([]\s*F\d+(\s*,\s*F\d+)*\s*[)\]]/g, "").replace(/[ \t]+\n/g, "\n");
    out[f.key] = format === "reddit" && f.key === "reply" ? withDisclosure(clean) : clean;
  }
  return out;
}

/** Tool names that look like domains ("Snov.io", "Hunter.io") aren't links. */
const BRAND_NAMES = BRAND_DEFS.flatMap((b) => [b.name, ...b.aliases]).filter((a) => a.includes("."));
const withoutBrandNames = (s: string) => BRAND_NAMES.reduce((t, a) => t.replace(new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " "), s);

const allText = (fields: Record<string, string>) => Object.values(fields).join("\n");
const mentionsAero = (s: string) => /aero\s?leads/i.test(s.replace(DISCLOSURE, ""));
const SUPERLATIVE = /\b(best|#1|number one|no\.? ?1|leading|most accurate|cheapest|largest|biggest|fastest|guarantee\w*|100%)\b/i;

/** Numbers the text may use besides cited facts: the signals, the label, the link, this year and last. */
function allowedNumbers(input: DraftInput, factIds: string[], link: string, now: Date): Set<string> {
  const byId = new Map(input.facts.map((f) => [f.id, f]));
  const year = now.getUTCFullYear();
  return new Set([
    ...factIds.flatMap((id) => numbers(byId.get(id)?.text ?? "")),
    ...input.topic.examples.flatMap(numbers),
    ...numbers(input.topic.label),
    ...numbers(link),
    String(year),
    String(year + 1),
  ]);
}

/** Why a draft must be rejected, or null when every check passes. Used for model output and for admin edits. */
export function verifyDraft(format: DraftFormat, fields: Record<string, string>, factIds: string[], input: DraftInput, now = new Date()): string | null {
  const spec = FORMAT_SPEC[format];
  for (const f of spec.fields) {
    const v = fields[f.key] ?? "";
    if (v.trim().length < f.min) return `${f.label.toLowerCase()} is too short`;
    if (v.length > f.max + (format === "reddit" ? DISCLOSURE.length + 2 : 0)) return `${f.label.toLowerCase()} is too long`;
  }
  const byId = new Map(input.facts.map((f) => [f.id, f]));
  const unknown = factIds.find((id) => !byId.has(id));
  if (unknown) return `cites unknown fact ${unknown.slice(0, 20)}`;
  if (!factIds.length) return "cites no AeroLeads fact";
  const text = allText(fields);
  const link = contentUtmLink(format, input.topic.key);
  const linkCount = text.split(link).length - 1;
  if (linkCount === 0) return "is missing the tracking link";
  if (linkCount > 1) return "has the tracking link more than once";
  if (!(fields[spec.linkField] ?? "").includes(link)) return `the tracking link isn't in the ${spec.fields.find((f) => f.key === spec.linkField)!.label.toLowerCase()}`;
  const body = text.replaceAll(link, " ");
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|io|ai|net|org|co)\b/i.test(withoutBrandNames(body).replace(/aeroleads\.com/gi, ""))) return "has a link other than the tracking link";
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(body)) return "contains an email address";
  if (!mentionsAero(body)) return "doesn't mention AeroLeads";
  if (/\b(up\s?vote|dm me|pm me|like and (share|subscribe) to win)\b/i.test(body)) return "asks for votes or private messages";
  const cited = factIds.map((id) => byId.get(id)!.text).join(" ");
  for (const sentence of body.split(/(?<=[.!?\n])\s+/)) {
    const m = SUPERLATIVE.exec(sentence);
    if (m && mentionsAero(sentence) && !new RegExp(m[1].replace(/[#.?]/g, "\\$&"), "i").test(cited)) return `unsupported claim about AeroLeads ("${m[1]}")`;
  }
  const allowed = allowedNumbers(input, factIds, link, now);
  const stray = claimNumbers(body).find((n) => !allowed.has(n));
  if (stray) return `uses the number ${stray}, which isn't in a cited fact or the signals`;
  if (/\$|€|£/.test(body) && !/\$|€|£/.test(cited) && !input.topic.examples.some((e) => /\$|€|£/.test(e))) return "mentions a price without citing a pricing fact";
  if (format === "reddit") {
    const reply = fields.reply.trim();
    if (!reply.endsWith(DISCLOSURE) || reply.split(DISCLOSURE).length !== 2) return "must end with the disclosure line, once";
  }
  if (format === "youtube" && fields.thumbnail.trim().split(/\s+/).length > 6) return "thumbnail text has more than 6 words";
  if (format === "blog" && fields.outline.split("\n").filter((l) => /^\s*(-|\d+[.)])\s+\S/.test(l)).length < 4) return "the outline has fewer than 4 sections";
  return null;
}

/* ------------------------------------------------------------------ */
/* Quality score (0–100): hook, specificity, verified facts, CTA        */
/* ------------------------------------------------------------------ */

const CLICHE = /^(in today'?s|are you (tired|struggling)|have you ever|let'?s (talk|dive)|did you know|in the (fast|ever))/i;
const CTA_VERB = /\b(try|start|see|compare|get|check|test|sign up|download|grab|find out|learn)\b/i;
const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

function firstLine(format: DraftFormat, fields: Record<string, string>): string {
  const v = fields[FORMAT_SPEC[format].hookField] ?? "";
  return (v.split(/\n|(?<=[.!?])\s/)[0] ?? "").trim();
}

/** Target length in words of the main text, per format (a 60-second script is ~150 spoken words). */
const TARGET_WORDS: Record<DraftFormat, [string, number, number]> = {
  linkedin: ["post", 90, 220],
  youtube: ["script", 130, 170],
  blog: ["outline", 60, 220],
  reddit: ["reply", 70, 170],
};

/**
 * 0–100 in four parts of 25. A checklist, not a judgment of taste:
 * hook (short, concrete, no cliché opener), specificity (the topic's own tools and words,
 * target length), verified facts (how many cited facts back it), CTA (the tracking link
 * with an action verb next to it).
 */
export function qualityScore(format: DraftFormat, fields: Record<string, string>, factIds: string[], input: DraftInput): { score: number; parts: QualityParts } {
  const text = allText(fields);
  const lower = text.toLowerCase();
  const hookLine = firstLine(format, fields);
  const hw = words(hookLine).length;
  const subjectTerms = input.topic.key.split(":")[1].split("|").map((s) => s.toLowerCase());
  const hook =
    (hw > 0 && hw <= 10 ? 10 : hw <= 16 ? 6 : 0) +
    (/\?|\d/.test(hookLine) ? 5 : 0) +
    (subjectTerms.some((t) => hookLine.toLowerCase().includes(t)) ? 5 : 0) +
    (hookLine && !CLICHE.test(hookLine) ? 5 : 0);
  const exampleWords = new Set(input.topic.examples.flatMap(words).filter((w) => w.length > 3));
  const overlap = new Set(words(text).filter((w) => exampleWords.has(w))).size;
  const [field, lo, hi] = TARGET_WORDS[format];
  const wc = words(fields[field] ?? "").length;
  const specificity =
    (subjectTerms.every((t) => lower.includes(t)) ? 8 : subjectTerms.some((t) => lower.includes(t)) ? 4 : 0) +
    (overlap >= 8 ? 9 : overlap >= 4 ? 5 : 0) +
    (wc >= lo && wc <= hi ? 8 : wc >= lo * 0.8 && wc <= hi * 1.2 ? 4 : 0);
  const facts = factIds.length >= 3 ? 25 : factIds.length === 2 ? 20 : factIds.length === 1 ? 12 : 0;
  const link = contentUtmLink(format, input.topic.key);
  const linkSentence = text.split(/\n|(?<=[.!?])\s/).find((l) => l.includes(link)) ?? "";
  const linkField = fields[FORMAT_SPEC[format].linkField] ?? "";
  const cta = (text.includes(link) ? 15 : 0) + (CTA_VERB.test(linkSentence.replace(link, "")) ? 10 : CTA_VERB.test(linkField.replace(link, "")) ? 5 : 0);
  const parts = { hook, specificity, facts, cta };
  return { score: hook + specificity + facts + cta, parts };
}

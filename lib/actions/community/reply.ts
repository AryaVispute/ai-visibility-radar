/**
 * Reply drafts: a free model writes one short, helpful answer per top thread,
 * from Google's title and snippet only (the thread isn't fetched). AeroLeads is
 * mentioned only where it fits, with facts by id, and every draft ends with a
 * disclosure line. verifyReply() rejects anything it can't trace. Never posted.
 */
import { z } from "zod";
import type { AeroFact } from "../mention-gaps/types";
import type { Thread } from "./types";

export const DISCLOSURE = "Disclosure: I work at AeroLeads.";
/** Under Groq's 950-token request cap for Qwen; 700 cut some replies off mid-JSON. */
export const REPLY_MAX_TOKENS = 900;

/** utm_source=reddit|quora, utm_content=<community> ("r-sales"), or the platform when unknown. */
export function replyUtmLink(t: Pick<Thread, "platform" | "community">): string {
  const content = (t.community ?? t.platform).replace(/^r\//, "r-").toLowerCase();
  return `https://aeroleads.com/?utm_source=${t.platform}&utm_content=${encodeURIComponent(content)}`;
}

export interface ReplyInput {
  thread: Pick<Thread, "platform" | "community" | "title" | "snippet" | "competitors" | "intent">;
  facts: AeroFact[];
}

export function replyPrompt({ thread: t, facts }: ReplyInput): string {
  const where = t.platform === "reddit" ? `a Reddit thread${t.community ? ` in ${t.community}` : ""}` : "a Quora question";
  return [
    `Write a short, genuinely helpful reply to ${where}. You only see its title and the search snippet below, not the full thread, so don't assume details that aren't there.`,
    "",
    `Title: ${t.title}`,
    `Snippet: ${t.snippet}`,
    t.competitors.length ? `Tools named: ${t.competitors.join(", ")}` : "No tools named.",
    "",
    "Rules:",
    "- Answer the question first, honestly and practically, like an experienced sales or recruiting person would.",
    "- Compare 2 or 3 options fairly. Prefer the tools the person named. Describe other tools only in general terms (what kind of tool it is); never state their prices, plan limits, data sizes or accuracy.",
    "- Mention AeroLeads only if it truly fits the question, in 1 or 2 sentences, using ONLY the facts below (cite their ids). If it doesn't fit, leave it out and return an empty fact_ids list.",
    "- Suggest testing any tool on a small sample before paying.",
    `- If you mention AeroLeads you may include this link once: ${replyUtmLink(t)} . No other links.`,
    "- 70 to 170 words. Plain text, short paragraphs, no headings, no hype words, no emojis, no email addresses. Don't ask for upvotes or DMs.",
    `- End with this exact last line: ${DISCLOSURE}`,
    "",
    "Facts about AeroLeads (quoted from aeroleads.com):",
    ...facts.map((f) => `${f.id}: ${f.text}`),
    "",
    "Reply with ONLY this JSON object:",
    '{"reply":"...","fact_ids":["F1"]}',
  ].join("\n");
}

export const replySchema = z.object({
  reply: z.string().min(250).max(1500),
  fact_ids: z.array(z.string()).max(4),
});
export type Reply = z.infer<typeof replySchema>;

export const numbers = (s: string) => (s.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, "").replace(/,/g, ""));
/** Numbers that are claims: everything except a bare small count ("2 options", "step 3"). */
export const claimNumbers = (s: string) =>
  [...s.matchAll(/\d[\d,.]*(\s*(%|x\b|k\b|m\b|\+|percent|million|billion))?/gi)]
    .filter((m) => !(/^[1-5]$/.test(m[0]) && !m[1]))
    .map((m) => m[0].replace(/\s*(%|x|k|m|\+|percent|million|billion)$/i, "").replace(/[,.]+$/, "").replace(/,/g, ""));
/**
 * The disclosure is added by code, not left to the model: any wording of it is
 * removed and the exact line is appended, so every draft ends with it.
 */
export function withDisclosure(text: string): string {
  const body = text
    // any wording of the disclosure, anywhere ("(Disclosure: I'm with AeroLeads.)")
    .replace(/\(?\s*(full\s+)?disclosure\s*[:\-–—][^.\n)]*aero\s?leads[^.\n)]*[.)]*\)?/gi, "")
    // fact ids the model copied into the text ("(F2)", "[F26, F3]"); never meant for readers
    .replace(/\s*[([]\s*F\d+(\s*,\s*F\d+)*\s*[)\]]/g, "")
    .replace(/\bF\d+\b:?\s*/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\s+$/, "");
  return `${body}\n\n${DISCLOSURE}`;
}

const mentionsAero = (s: string) => /aero\s?leads/i.test(s.replace(DISCLOSURE, ""));

/** Why a draft must be rejected, or null when it passes every check. */
export function verifyReply(reply: Reply, input: ReplyInput): string | null {
  const byId = new Map(input.facts.map((f) => [f.id, f]));
  const unknown = reply.fact_ids.find((id) => !byId.has(id));
  if (unknown) return `cites unknown fact ${unknown.slice(0, 20)}`;
  const text = reply.reply.trim();
  if (!text.endsWith(DISCLOSURE)) return "doesn't end with the disclosure line";
  if (text.split(DISCLOSURE).length - 1 !== 1) return "has the disclosure line more than once";
  const link = replyUtmLink(input.thread);
  const body = text.replaceAll(link, "");
  if (/https?:\/\/|www\./i.test(body)) return "has a link other than the tracking link";
  if (text.split(link).length - 1 > 1) return "has the tracking link more than once";
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(body)) return "contains an email address";
  if (/\b(up\s?vote|dm me|pm me|message me)\b/i.test(body)) return "asks for votes or private messages";
  const aero = mentionsAero(body);
  if (aero && reply.fact_ids.length === 0) return "mentions AeroLeads without citing a fact";
  if (!aero && text.includes(link)) return "has the link without mentioning AeroLeads";
  const allowed = new Set([...reply.fact_ids.flatMap((id) => numbers(byId.get(id)!.text)), ...numbers(input.thread.title), ...numbers(input.thread.snippet), ...numbers(link)]);
  const stray = claimNumbers(body).find((n) => !allowed.has(n));
  if (stray) return `uses the number ${stray}, which isn't in a cited fact or the thread`;
  if (/\$|€|£/.test(body) && !reply.fact_ids.some((id) => /\$|€|£/.test(byId.get(id)!.text)) && !/\$|€|£/.test(`${input.thread.title} ${input.thread.snippet}`)) {
    return "mentions a price without citing a pricing fact";
  }
  return null;
}

export { mentionsAero };

/**
 * Pitch drafts: a free model writes one short email per top opportunity, using
 * only the article's real title, the tools it lists, and AeroLeads facts by id.
 * verifyPitch() rejects anything it can't trace back. Drafts are never sent.
 */
import { z } from "zod";
import type { Brand } from "../../types";
import type { AeroFact } from "./types";

export const PITCH_MAX_TOKENS = 700;

export function utmLink(host: string): string {
  const site = host.replace(/^www\./, "");
  return `https://aeroleads.com/?utm_source=outreach&utm_content=${encodeURIComponent(site)}`;
}

export interface PitchInput {
  title: string;
  url: string;
  host: string;
  competitors: Brand[];
  author: string | null;
  facts: AeroFact[];
}

export function pitchPrompt(p: PitchInput): string {
  return [
    "Write a short, friendly outreach email to the author or editor of an article, asking them to consider adding AeroLeads (a B2B email and phone finder) to it.",
    "Rules:",
    `- Greet ${p.author ? `"${p.author}" by first name` : 'with "Hi there"'}.`,
    `- Mention the article by its exact title in double quotes: "${p.title}".`,
    `- Mention that it already covers: ${p.competitors.join(", ")}. Say nothing else about those tools.`,
    "- Say why AeroLeads could fit, using ONLY the facts below. Do not add any feature, number, price, customer or claim that is not in a fact. Use 2 or 3 facts.",
    `- Include this link exactly once: ${utmLink(p.host)}`,
    "- 80 to 130 words in the body. Plain text. No email addresses. Sign off as \"[Your name], AeroLeads\".",
    "",
    "Facts about AeroLeads (quoted from aeroleads.com):",
    ...p.facts.map((f) => `${f.id}: ${f.text}`),
    "",
    "Reply with ONLY this JSON object:",
    '{"subject":"...","body":"...","fact_ids":["F1","F2"]}',
  ].join("\n");
}

export const pitchSchema = z.object({
  subject: z.string().min(3).max(140),
  body: z.string().min(200).max(1600),
  fact_ids: z.array(z.string()).min(1).max(6),
});
export type Pitch = z.infer<typeof pitchSchema>;

const numbers = (s: string) => (s.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/, "").replace(/,/g, ""));

/** Why a draft must be rejected, or null when every claim traces to its inputs. */
export function verifyPitch(pitch: Pitch, p: PitchInput): string | null {
  const byId = new Map(p.facts.map((f) => [f.id, f]));
  const unknown = pitch.fact_ids.find((id) => !byId.has(id));
  if (unknown) return `cites unknown fact ${unknown.slice(0, 20)}`;
  const text = `${pitch.subject}\n${pitch.body}`;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text.replace(utmLink(p.host), ""))) return "contains an email address";
  if (!pitch.body.includes(`"${p.title}"`) && !pitch.body.includes(`“${p.title}”`)) return "doesn't quote the article title exactly";
  const linkCount = pitch.body.split(utmLink(p.host)).length - 1;
  if (linkCount !== 1) return `has the tracking link ${linkCount} times, expected once`;
  // Every number must come from a cited fact, the title, or the link.
  const allowed = new Set([...pitch.fact_ids.flatMap((id) => numbers(byId.get(id)!.text)), ...numbers(p.title), ...numbers(utmLink(p.host))]);
  const stray = numbers(text.replace(utmLink(p.host), "")).find((n) => !allowed.has(n));
  if (stray) return `uses the number ${stray}, which isn't in a cited fact`;
  if (/\$|€|£/.test(text) && !pitch.fact_ids.some((id) => /\$|€|£/.test(byId.get(id)!.text))) return "mentions a price without citing a pricing fact";
  return null;
}

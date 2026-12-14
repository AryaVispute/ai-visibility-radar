/**
 * Reads a fetched article: which tracked brands it lists, whether AeroLeads is
 * there, its type, and the author / contact links ONLY as published on the page.
 * Nothing is guessed: no author → null, no contact link → null, never an email. Pure.
 */
import { BRAND_DEFS } from "../../brands";
import type { Brand } from "../../types";
import { decodeEntities, extractFacts, parseAttrs, stripTags, TAG_BODY } from "../index-audit/html";
import type { PageType } from "./types";

/** Hosts we never pitch: the brands themselves and communities (module 3 covers those). */
const COMMUNITY_HOSTS = ["reddit.com", "quora.com", "youtube.com", "linkedin.com", "facebook.com", "x.com", "twitter.com", "tiktok.com", "instagram.com"];
const DIRECTORY_HOSTS = ["g2.com", "capterra.com", "getapp.com", "softwareadvice.com", "trustradius.com", "producthunt.com", "saasworthy.com", "alternativeto.net", "sourceforge.net", "slashdot.org", "saashub.com", "crozdesk.com", "gartner.com"];

const hostOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");
const onHost = (host: string, list: string[]) => list.some((d) => host === d || host.endsWith(`.${d}`));

/** Why a search result is not fetched, or null when it's a candidate. */
export function excludeReason(url: string): string | null {
  let host: string;
  try {
    host = hostOf(url);
  } catch {
    return "invalid URL";
  }
  const brand = BRAND_DEFS.find((b) => onHost(host, b.domains));
  if (brand) return brand.isTarget ? "AeroLeads' own site" : `${brand.name}'s own site`;
  if (onHost(host, COMMUNITY_HOSTS)) return "community or social site (see Community Radar)";
  if (/\.pdf($|\?)/i.test(url)) return "PDF";
  return null;
}

/** Page type from the URL, the title and the host. Listicles are the main target. */
export function pageType(url: string, title: string): PageType {
  const host = hostOf(url);
  const t = `${title} ${new URL(url).pathname.replace(/[-_/]/g, " ")}`.toLowerCase();
  if (onHost(host, DIRECTORY_HOSTS)) return "directory";
  if (/\b(best|top \d+|\d+ (best|top)|alternatives?|competitors?|tools (for|to)|list of)\b/.test(t)) return "listicle";
  if (/\bvs\.?\b|versus|compare|comparison/.test(t)) return "comparison";
  if (/\breview(s|ed)?\b/.test(t)) return "review";
  return "other";
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Tracked brands on the page. Web pages use common words ("hunter", "apollo"),
 * so a brand counts only with its exact casing in the main text, or a link to its own site.
 */
export function brandsOnPage(mainText: string, linkHosts: string[]): Brand[] {
  const found: Brand[] = [];
  for (const def of BRAND_DEFS) {
    const aliases = [...new Set([def.name, ...def.aliases])].sort((a, b) => b.length - a.length).map(escape);
    const re = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${aliases.join("|")})(?![\\p{L}\\p{N}_])`, "u");
    const linked = linkHosts.some((h) => onHost(h, def.domains));
    // AeroLeads: any casing counts (it isn't a common word).
    const inText = def.isTarget ? new RegExp(re.source, "iu").test(mainText) : re.test(mainText);
    if (linked || inText) found.push(def.name);
  }
  return found;
}

/** The site's own name: og:site_name, else the first label of the host ("artisan" for artisan.co). */
export function siteName(html: string, url: string): string {
  const head = /<head\b[\s\S]*?<\/head>/i.exec(html)?.[0] ?? "";
  const og = [...head.matchAll(new RegExp(`<meta\\b${TAG_BODY}>`, "gi"))].map((m) => parseAttrs(m[0])).find((a) => (a.property ?? "").toLowerCase() === "og:site_name");
  const name = og?.content ? clean(og.content) : "";
  return name && name.length <= 40 ? name : hostOf(url).split(".")[0];
}

/**
 * A vendor blog lists its own product: the site's name appears as a tool in its
 * own article (3+ times, exact casing, or a heading about it). Independent
 * review sites and blogs don't. Heuristic, shown as a tag; it lowers the score.
 */
export function isVendorBlog(mainText: string, html: string, url: string): boolean {
  const name = siteName(html, url).replace(/\s*(blog|\|.*)$/i, "").trim();
  if (name.length < 3 || /alternative|review|compare|list|best|top/i.test(name)) return false;
  const re = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "gu");
  const inText = (mainText.match(re) ?? []).length;
  const inHeading = [...html.matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].some((m) => re.test(clean(m[1])));
  return inText >= 3 || inHeading;
}

/** The article's own title: its H1, else the page title without a " | Site" / " - Site" suffix. */
export function articleTitle(h1: string | null, title: string | null): string | null {
  if (h1 && h1.length >= 10 && h1.length <= 160) return h1;
  if (!title) return h1;
  return title.replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, "").trim() || title;
}

export interface ArticleFacts {
  title: string | null;
  vendorBlog: boolean;
  wordCount: number;
  competitors: Brand[];
  aeroleadsPresent: boolean;
  author: string | null;
  authorSource: string | null;
  contactUrl: string | null;
  writeForUsUrl: string | null;
}

const clean = (s: string) => decodeEntities(stripTags(s)).replace(/\s+/g, " ").trim();

/** A plausible person or organization name: 2–60 chars, no URLs, no emails, not a placeholder. */
function plausibleAuthor(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = clean(name).replace(/^by\s+/i, "");
  if (n.length < 2 || n.length > 60) return null;
  if (/@|https?:|www\.|\{|\}|admin|unknown|staff writer$/i.test(n)) return null;
  return n;
}

function jsonLdAuthor(html: string): string | null {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const stack: unknown[] = [JSON.parse(m[1])];
      while (stack.length) {
        const node = stack.pop();
        if (Array.isArray(node)) stack.push(...node);
        else if (node && typeof node === "object") {
          const o = node as Record<string, unknown>;
          const a = o.author;
          const first = Array.isArray(a) ? a[0] : a;
          if (first && typeof first === "object" && typeof (first as Record<string, unknown>).name === "string") {
            const name = plausibleAuthor((first as Record<string, string>).name);
            if (name) return name;
          }
          if (typeof first === "string") {
            const name = plausibleAuthor(first);
            if (name) return name;
          }
          stack.push(...Object.values(o).filter((v) => v && typeof v === "object"));
        }
      }
    } catch {
      /* invalid JSON-LD: ignore */
    }
  }
  return null;
}

function findAuthor(html: string): { author: string | null; source: string | null } {
  const head = /<head\b[\s\S]*?<\/head>/i.exec(html)?.[0] ?? "";
  const meta = [...head.matchAll(new RegExp(`<meta\\b${TAG_BODY}>`, "gi"))].map((m) => parseAttrs(m[0])).find((a) => (a.name ?? "").toLowerCase() === "author" || (a.property ?? "").toLowerCase() === "article:author");
  const metaName = meta && !/^https?:/i.test(meta.content ?? "") ? plausibleAuthor(meta.content) : null;
  if (metaName) return { author: metaName, source: "meta author tag" };
  const ld = jsonLdAuthor(html);
  if (ld) return { author: ld, source: "structured data (JSON-LD)" };
  const rel = /<a\b[^>]*rel=["'][^"']*\bauthor\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/i.exec(html);
  const relName = rel ? plausibleAuthor(rel[1]) : null;
  if (relName) return { author: relName, source: "author link" };
  return { author: null, source: null };
}

const WRITE_FOR_US = /write[\s-]*for[\s-]*us|guest[\s-]*post|contribut(e|or)|submit[\s-]*(a[\s-]*)?(guest|article|post)/i;
const WRITE_FOR_US_PATH = /write[-_]?for[-_]?us|guest|contribut|submit/i;
const CONTACT_LABEL = /^(contact( us)?|get in touch|talk to us)$/i;
const CONTACT_PATH = /(^|\/)(contact([-_]?(us|sales))?|get[-_]?in[-_]?touch)(\/|$|\.)/i;

/**
 * A link counts as a contact or write-for-us page only if its own path says so
 * (or its label is exactly "Contact"), and it isn't the article or the home page.
 */
export function contactKind(href: string, label: string, pageUrl: string): "contact" | "write_for_us" | null {
  let u: URL;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const page = new URL(pageUrl);
  if (u.pathname === "/" || u.pathname.replace(/\/$/, "") === page.pathname.replace(/\/$/, "")) return null;
  if (WRITE_FOR_US_PATH.test(u.pathname) || (WRITE_FOR_US.test(label) && WRITE_FOR_US_PATH.test(u.pathname))) return "write_for_us";
  if (CONTACT_PATH.test(u.pathname) || (CONTACT_LABEL.test(label.trim()) && /contact|touch/i.test(u.pathname))) return "contact";
  return null;
}

/** Contact and "write for us" pages linked from this page (same site only). */
function findLinks(html: string, pageUrl: string): { contactUrl: string | null; writeForUsUrl: string | null; hosts: string[] } {
  const base = new URL(pageUrl);
  const site = base.hostname.replace(/^www\./, "");
  let contactUrl: string | null = null;
  let writeForUsUrl: string | null = null;
  const hosts = new Set<string>();
  for (const m of html.matchAll(new RegExp(`<a\\b(${TAG_BODY})>([\\s\\S]*?)<\\/a>`, "gi"))) {
    const attrs = parseAttrs(`<a ${m[1]}>`);
    if (!attrs.href || /^(mailto|tel|javascript):/i.test(attrs.href)) continue;
    let u: URL;
    try {
      u = new URL(attrs.href, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol)) continue;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    hosts.add(host);
    if (host !== site) continue;
    u.hash = "";
    const kind = contactKind(u.toString(), clean(m[2]), pageUrl);
    if (kind === "write_for_us" && !writeForUsUrl) writeForUsUrl = u.toString();
    else if (kind === "contact" && !contactUrl) contactUrl = u.toString();
  }
  return { contactUrl, writeForUsUrl, hosts: [...hosts] };
}

export function readArticle(html: string, url: string): ArticleFacts {
  const facts = extractFacts(html, url);
  const links = findLinks(html, url);
  const brands = brandsOnPage(facts.mainText, links.hosts);
  const { author, source } = findAuthor(html);
  return {
    title: articleTitle(facts.h1, facts.title),
    vendorBlog: isVendorBlog(facts.mainText, html, url),
    wordCount: facts.wordCount,
    competitors: brands.filter((b) => b !== "AeroLeads"),
    aeroleadsPresent: brands.includes("AeroLeads"),
    author,
    authorSource: source,
    contactUrl: links.contactUrl,
    writeForUsUrl: links.writeForUsUrl,
  };
}

/* ------------------------------------------------------------------ */
/* Scoring                                                              */
/* ------------------------------------------------------------------ */

const TYPE_POINTS: Record<PageType, number> = { listicle: 20, directory: 12, comparison: 10, review: 8, other: 0 };

/** Points taken off when another sales-tool company wrote the list (harder to get into). */
export const VENDOR_PENALTY = 20;

/**
 * Opportunity score (0–100): competitors listed (8 each, up to 7 → 56),
 * search position (top result 20, 10th 2), page type (listicle 20 … other 0),
 * minus 20 for a vendor's own blog. Only pages without AeroLeads that list a competitor count.
 */
export function scoreOpportunity(p: { competitors: Brand[]; aeroleadsPresent: boolean; bestPosition: number; pageType: PageType | null; vendorBlog?: boolean }): number | null {
  if (p.aeroleadsPresent || p.competitors.length === 0 || !p.pageType) return null;
  const position = Math.max(0, 22 - 2 * p.bestPosition);
  return Math.max(0, Math.min(100, p.competitors.length * 8 + position + TYPE_POINTS[p.pageType] - (p.vendorBlog ? VENDOR_PENALTY : 0)));
}

export const TOP_N = 20;

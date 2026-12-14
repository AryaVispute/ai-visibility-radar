/**
 * Small, dependency-free HTML field extraction for the audit. Regex-based on
 * purpose: we need a handful of head tags, the H1s, links and the main text.
 */

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", bull: "•", middot: "·" };

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] ?? m;
  });
}

/** One start or end tag, with quoted attributes that may contain ">" (e.g. data-action="click->x#y"). */
export const TAG_BODY = `(?:[^>"']|"[^"]*"|'[^']*')*`;
const TAG = new RegExp(`<[!/a-zA-Z]${TAG_BODY}>`, "g");

/** Removes tags (attribute-aware). */
export const stripTags = (s: string) => s.replace(TAG, " ");

const clean = (s: string) => decodeEntities(stripTags(s)).replace(/\s+/g, " ").trim();

/** Attributes of one start tag, lower-cased names. */
export function parseAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  const inner = tag.replace(/^<[a-z0-9]+/i, "").replace(/\/?>$/, "");
  for (const m of inner.matchAll(re)) attrs[m[1].toLowerCase()] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  return attrs;
}

function startTags(html: string, name: string): Record<string, string>[] {
  return [...html.matchAll(new RegExp(`<${name}\\b${TAG_BODY}>`, "gi"))].map((m) => parseAttrs(m[0]));
}

function stripBlocks(html: string, names: string[]): string {
  let out = html;
  for (const n of names) out = out.replace(new RegExp(`<${n}\\b[\\s\\S]*?</${n}>`, "gi"), " ");
  return out;
}

export interface HtmlFacts {
  title: string | null;
  metaDescription: string | null;
  metaRobots: string | null;
  canonical: string | null;
  h1: string | null;
  h1Count: number;
  mainText: string;
  wordCount: number;
  /** Unique same-site link targets (fragment removed). */
  internalLinks: number;
}

export function extractFacts(html: string, pageUrl: string): HtmlFacts {
  const noComments = html.replace(/<!--[\s\S]*?-->/g, " ");
  const head = /<head\b[\s\S]*?<\/head>/i.exec(noComments)?.[0] ?? noComments;

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head);
  const metas = startTags(head, "meta");
  const metaContent = (name: string) => {
    const m = metas.find((a) => (a.name ?? "").toLowerCase() === name);
    return m ? (m.content ?? "").trim() : null;
  };
  const robots = [metaContent("robots"), metaContent("googlebot")].filter((v): v is string => v !== null);
  const canonicalTag = startTags(head, "link").find((a) => (a.rel ?? "").toLowerCase().split(/\s+/).includes("canonical"));

  const h1s = [...noComments.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => clean(m[1])).filter(Boolean);

  const bodyHtml = /<body\b[\s\S]*<\/body>/i.exec(noComments)?.[0] ?? noComments;
  const withoutCode = stripBlocks(bodyHtml, ["script", "style", "noscript", "svg", "template", "iframe"]);
  const main = /<main\b[\s\S]*?<\/main>/i.exec(withoutCode)?.[0];
  const mainHtml = main ?? stripBlocks(withoutCode, ["nav", "header", "footer", "aside"]);
  const mainText = clean(mainHtml);
  const wordCount = mainText.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)?.length ?? 0;

  const base = new URL(pageUrl);
  const host = base.host.replace(/^www\./, "");
  const links = new Set<string>();
  for (const a of startTags(bodyHtml, "a")) {
    if (!a.href || /^(mailto|tel|javascript):/i.test(a.href)) continue;
    try {
      const u = new URL(a.href, base);
      if (!/^https?:$/.test(u.protocol) || u.host.replace(/^www\./, "") !== host) continue;
      u.hash = "";
      links.add(u.toString());
    } catch {
      /* ignore malformed hrefs */
    }
  }

  return {
    title: titleMatch ? clean(titleMatch[1]) || null : null,
    metaDescription: metaContent("description") || null,
    metaRobots: robots.length ? robots.join(", ") : null,
    canonical: canonicalTag?.href ? new URL(canonicalTag.href, base).toString() : null,
    h1: h1s[0] ?? null,
    h1Count: h1s.length,
    mainText,
    wordCount,
    internalLinks: links.size,
  };
}

/** Canonical from a Link: <url>; rel="canonical" response header. */
export function canonicalFromLinkHeader(header: string | null, pageUrl: string): string | null {
  if (!header) return null;
  for (const part of header.split(/,(?=\s*<)/)) {
    const m = /<([^>]+)>\s*;(.*)$/.exec(part.trim());
    if (m && /rel\s*=\s*"?canonical"?/i.test(m[2])) return new URL(m[1], pageUrl).toString();
  }
  return null;
}

/** Compares URLs ignoring a trailing slash, the fragment, host case and www. */
export function sameUrl(a: string, b: string): boolean {
  const norm = (s: string) => {
    const u = new URL(s);
    u.hash = "";
    const path = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
    return `${u.protocol}//${u.host.toLowerCase().replace(/^www\./, "")}${path}${u.search}`;
  };
  try {
    return norm(a) === norm(b);
  } catch {
    return a === b;
  }
}

export function hasNoindex(value: string | null): boolean {
  if (!value) return false;
  // X-Robots-Tag may be scoped: "googlebot: noindex". Any noindex/none counts.
  return /(^|[\s,:;])(noindex|none)($|[\s,;])/i.test(value);
}

/* ------------------------------------------------------------------ */
/* Near-duplicate detection: MinHash over 5-word shingles               */
/* ------------------------------------------------------------------ */

export const MINHASH_SIZE = 128;
const SHINGLE = 5;

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function mix(x: number, seed: number): number {
  let h = (x ^ Math.imul(seed, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Signed 32-bit MinHash signature (fits Postgres integer[]), or null for very short texts. */
export function minhash(text: string): number[] | null {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < SHINGLE) return null;
  const shingles = new Set<number>();
  for (let i = 0; i + SHINGLE <= words.length; i++) shingles.add(fnv1a(words.slice(i, i + SHINGLE).join(" ")));
  const sig = new Array<number>(MINHASH_SIZE).fill(0xffffffff);
  for (const s of shingles) {
    for (let k = 0; k < MINHASH_SIZE; k++) {
      const v = mix(s, k + 1);
      if (v < sig[k]) sig[k] = v;
    }
  }
  return sig.map((v) => v | 0);
}

/** Estimated Jaccard similarity of two signatures (share of equal slots). */
export function similarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n === 0) return 0;
  let same = 0;
  for (let i = 0; i < n; i++) if (a[i] === b[i]) same++;
  return same / n;
}

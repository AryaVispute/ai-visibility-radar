/**
 * Is a site run by a sales or data tool company? Used by the Mention Gap Finder
 * to rank independent publishers (review sites, media, personal blogs,
 * directories) above vendor blogs, which rarely add a competitor to their list.
 *
 * Three signals, strongest first:
 *   1. the domain is on a hand-checked list of sales/data tool companies;
 *   2. the domain's name matches a tracked brand or a tool the radar's AI
 *      answers named (discovered_brands), unless it's a known publisher;
 *   3. the article lists the site's own product (page heuristic in page.ts).
 */
import { BRAND_DEFS } from "../brands";

/** Sales, data and sales-adjacent software companies seen in results. Checked by hand. */
export const VENDOR_DOMAINS = [
  "anymailfinder.com", "artisan.co", "billionverify.com", "clay.com", "cliently.com", "cognism.com", "datacaptive.com",
  "datanyze.com", "demandbase.com", "distillintelligence.com", "evaboot.com", "findymail.com", "fullenrich.com",
  "getspike.ai", "gumloop.com", "headsup.bot", "herohunt.ai", "hubspot.com", "hyperclapper.com", "influ2.com",
  "insidesales.com", "instantly.ai", "klenty.com", "larksuite.com", "leadhuntai.com", "leadinfo.com", "lemlist.com",
  "listkit.io", "mailforge.ai", "metaview.ai", "pin.com", "pipedrive.com", "prospeo.io", "rb2b.com", "salesforce.com",
  "salesforge.ai", "salesgenie.com", "saleshandy.com", "seamless.ai", "skrapp.io", "smarte.pro", "supered.io",
  "techsalerator.com", "uplead.com", "zendesk.com",
];

/** Review sites, media, job boards and data publishers: never vendors, even when the radar named them. */
export const PUBLISHER_NAMES = [
  "capterra", "g2", "gartner", "trustradius", "getapp", "softwareadvice", "producthunt", "statista", "forbes", "techcrunch",
  "linkedin", "indeed", "ziprecruiter", "medium", "substack", "wikipedia", "crunchbase", "pitchbook", "similarweb", "ibisworld",
];

export type VendorReason = "known vendor" | "tool name" | "lists own product";

/** "app.lemlist.com" → "lemlist.com" (last two labels; keeps co.uk-style pairs). */
export function registrableDomain(host: string): string {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  const n = parts.length >= 3 && /^(co|com|org|net)$/.test(parts[parts.length - 2]) && parts[parts.length - 1].length === 2 ? 3 : 2;
  return parts.slice(-n).join(".");
}

const key = (s: string) => s.toLowerCase().replace(/\.(com|io|ai|co|net|org|app)$/, "").replace(/[^a-z0-9]/g, "");

/** Lowercase name keys of tracked brands plus the radar's discovered tools ("Skrapp.io" → "skrapp"). */
export function toolNameKeys(discovered: string[]): Set<string> {
  const names = [...BRAND_DEFS.flatMap((b) => [b.name, ...b.aliases]), ...discovered];
  return new Set(names.map(key).filter((k) => k.length >= 4 && !PUBLISHER_NAMES.includes(k)));
}

/** Why a host counts as a vendor, or null for an independent publisher (domain signals only). */
export function vendorByDomain(host: string, toolKeys: Set<string>): VendorReason | null {
  const domain = registrableDomain(host);
  const stem = key(domain.split(".")[0]);
  if (PUBLISHER_NAMES.includes(stem)) return null;
  if (VENDOR_DOMAINS.includes(domain)) return "known vendor";
  if (toolKeys.has(stem)) return "tool name";
  return null;
}

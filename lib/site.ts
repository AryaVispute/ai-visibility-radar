/** Site-wide constants used by the report, build log, README and metadata. */
export const SITE_NAME = "AI Visibility Radar";
/** The deployed site (Vercel, custom domain). */
export const LIVE_URL = "https://radar.aryaaa.in";
export const REPO_URL = "https://github.com/AryaVispute/ai-visibility-radar";
export const SITE_DESCRIPTION = "How often free AI models recommend AeroLeads versus competitors when buyers ask which contact-data tool to use, where it's missing, and what to do next.";

const PLACEHOLDER_HOST = /(^|\.)example\.(com|org|net)$|\.(test|invalid|example)$/i;

/**
 * Absolute base URL for Open Graph tags: APP_URL when it is a real http(s) URL, else the live site.
 * Placeholders (example.com, *.test) and malformed values fall back to the live site, so link
 * previews never point somewhere that doesn't serve the images.
 */
export function siteUrl(raw: string | undefined = process.env.APP_URL): URL {
  const value = raw?.trim();
  if (value) {
    try {
      const url = new URL(value);
      if ((url.protocol === "https:" || url.protocol === "http:") && !PLACEHOLDER_HOST.test(url.hostname)) return url;
    } catch {
      /* malformed: use the live site */
    }
  }
  return new URL(LIVE_URL);
}

/** Site-wide constants used by the report, build log, README and metadata. */
export const SITE_NAME = "AI Visibility Radar";
/** The deployed site (Vercel, custom domain). */
export const LIVE_URL = "https://radar.aryaaa.in";
export const REPO_URL = "https://github.com/AryaVispute/ai-visibility-radar";
export const SITE_DESCRIPTION = "How often free AI models recommend AeroLeads versus competitors when buyers ask which contact-data tool to use, where it's missing, and what to do next.";

/** Absolute base URL for Open Graph tags: APP_URL when set, else the live site. */
export function siteUrl(): URL {
  return new URL(process.env.APP_URL || LIVE_URL);
}

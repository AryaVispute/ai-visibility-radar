/** Site-wide constants used by the report, build log, README and metadata. */
export const SITE_NAME = "AI Visibility Radar";
export const REPO_URL = "https://github.com/AryaVispute/ai-visibility-radar";
export const SITE_DESCRIPTION = "How often free AI models recommend AeroLeads versus competitors when buyers ask which contact-data tool to use, where it's missing, and what to do next.";

/** Absolute base URL for Open Graph tags (set APP_URL in Vercel; localhost otherwise). */
export function siteUrl(): URL {
  return new URL(process.env.APP_URL || "http://localhost:3000");
}

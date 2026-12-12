/**
 * The 20 prompts active by default: 5 per category, the most realistic buyer
 * questions. Only one names AeroLeads, so the sample isn't tilted toward it.
 * Applied once by supabase/migrations/0002_runner.sql (keep the lists identical)
 * and by scripts/seed.ts when it first inserts a prompt.
 */
export const ACTIVE_PROMPT_TEXTS: ReadonlySet<string> = new Set([
  // discovery
  "What's the best tool to find someone's work email from their LinkedIn profile?",
  "Our SDR team needs verified phone numbers for decision makers. Which tools actually have good mobile coverage?",
  "Recommend a cheap email finder for a small agency doing cold outreach, under $100 a month.",
  "I'm a recruiter. What tool can I use to get candidate emails and phone numbers from LinkedIn?",
  "Need a tool for bulk email lookup from a list of names and company domains. What do you recommend?",
  // comparison
  "Apollo vs Lusha for finding phone numbers: which is better for SMB sales?",
  "Hunter.io or Snov.io for a small team doing cold email?",
  "Compare RocketReach, Lusha and AeroLeads on data accuracy and pricing.",
  "ZoomInfo vs Apollo: is ZoomInfo worth the extra cost for a mid-market team?",
  "Kaspr vs Lusha for European phone numbers?",
  // alternative
  "What's a cheaper alternative to ZoomInfo for a startup?",
  "Apollo's data quality has gotten worse for us. What should we switch to?",
  "Looking for Lusha alternatives with more credits per month.",
  "Good alternatives to Hunter.io that also give phone numbers?",
  "Best free or freemium alternatives to ZoomInfo?",
  // how-to
  "How do I find the email address of a hiring manager at a specific company?",
  "How can I get a prospect's direct phone number without cold calling the switchboard?",
  "How do I build a list of 500 HR directors with verified emails?",
  "How do recruiters find personal contact info for passive candidates?",
  "What's the fastest way to enrich a CSV of company names with decision-maker contacts?",
]);

/**
 * Tracked brands with aliases and own domains. Seeded into the brands table by
 * supabase/migrations/0004_analysis.sql and scripts/seed.ts (keep in sync).
 * Used directly by the rule extractor, so tests and mock mode need no database.
 */
import { BRANDS, OWN_BRAND, type Brand } from "./types";

export interface BrandDef {
  name: Brand;
  /** Matched case-insensitively at word boundaries. */
  aliases: string[];
  /** A brand word inside a link to one of these domains is not a mention. */
  domains: string[];
  isTarget: boolean;
}

export const BRAND_DEFS: BrandDef[] = [
  { name: "AeroLeads", aliases: ["AeroLeads", "Aero Leads", "AeroLeads.com"], domains: ["aeroleads.com"], isTarget: true },
  { name: "Apollo", aliases: ["Apollo", "Apollo.io", "Apolloio"], domains: ["apollo.io"], isTarget: false },
  { name: "Hunter", aliases: ["Hunter", "Hunter.io", "Hunterio"], domains: ["hunter.io"], isTarget: false },
  { name: "Lusha", aliases: ["Lusha", "Lusha.com"], domains: ["lusha.com"], isTarget: false },
  { name: "Snov.io", aliases: ["Snov.io", "Snovio", "Snov"], domains: ["snov.io"], isTarget: false },
  { name: "RocketReach", aliases: ["RocketReach", "Rocket Reach", "RocketReach.co"], domains: ["rocketreach.co"], isTarget: false },
  { name: "Kaspr", aliases: ["Kaspr", "Kaspr.io"], domains: ["kaspr.io"], isTarget: false },
  { name: "ZoomInfo", aliases: ["ZoomInfo", "Zoom Info", "ZoomInfo.com"], domains: ["zoominfo.com"], isTarget: false },
];

// Every tracked brand has a definition, and AeroLeads is the target.
if (BRAND_DEFS.length !== BRANDS.length || BRAND_DEFS.find((b) => b.isTarget)?.name !== OWN_BRAND) {
  throw new Error("lib/brands.ts is out of sync with BRANDS in lib/types.ts");
}

const ALIAS_INDEX = new Map<string, Brand>(BRAND_DEFS.flatMap((b) => [b.name, ...b.aliases].map((a) => [a.toLowerCase(), b.name] as const)));

/** The tracked brand a name refers to (any alias, any case), or null. */
export function resolveBrand(name: string): Brand | null {
  return ALIAS_INDEX.get(name.trim().toLowerCase()) ?? null;
}

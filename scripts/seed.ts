/**
 * Seeds prompts and models into Supabase. Idempotent: safe to run repeatedly.
 *   npm run db:seed
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * Uses its own client because lib/supabase/server.ts is "server-only" (Next.js only).
 */
import { createClient } from "@supabase/supabase-js";
import { BRAND_DEFS } from "../lib/brands";
import { PROMPT_SEEDS } from "../lib/mock-data";
import { FREE_MODELS, LEGACY_PAID_MODELS, MANUAL_MODELS } from "../lib/models";
import { ACTIVE_PROMPT_TEXTS } from "../lib/prompt-selection";
import { fromModelInput, fromPromptInput } from "../lib/supabase/mappers";

function env(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name}. Add it to .env.local (see .env.example).`);
    process.exit(1);
  }
  return value;
}

async function main() {
  const db = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Prompts: insert new ones by text. "active" is only set on first insert
  // (20 of 40, see lib/prompt-selection.ts); existing prompts keep app edits.
  const prompts = await db
    .from("prompts")
    .upsert(
      PROMPT_SEEDS.map((p) => fromPromptInput({ ...p, active: ACTIVE_PROMPT_TEXTS.has(p.text) })),
      { onConflict: "text", ignoreDuplicates: true },
    )
    .select("id");
  if (prompts.error) throw new Error(`prompts: ${prompts.error.message}`);

  // Free API models and manual models: upsert by provider model id.
  const models = await db
    .from("models")
    .upsert(
      [...FREE_MODELS, ...MANUAL_MODELS].map((m) =>
        fromModelInput({ apiModelId: m.apiModelId, displayName: m.displayName, provider: m.provider, hasWebSearch: m.hasWebSearch, isFree: m.isFree, dailyLimit: m.dailyLimit, maxOutputTokens: m.maxOutputTokens, reasoningEffort: m.reasoningEffort, maxContinuations: m.maxContinuations, active: m.active }),
      ),
      { onConflict: "api_model_id" },
    )
    .select("id");
  if (models.error) throw new Error(`models: ${models.error.message}`);

  // The original paid lineup: keep rows for history, but never run them.
  const legacy = await db
    .from("models")
    .update({ active: false, is_free: false })
    .in("api_model_id", LEGACY_PAID_MODELS.map((m) => m.apiModelId))
    .select("id");
  if (legacy.error) throw new Error(`legacy models: ${legacy.error.message}`);

  // Tracked brands (migration 0004): upsert by name so alias and domain edits in lib/brands.ts apply.
  const brands = await db
    .from("brands")
    .upsert(
      BRAND_DEFS.map((b) => ({ name: b.name, aliases: b.aliases, domains: b.domains, is_tracked: true, is_target: b.isTarget })),
      { onConflict: "name" },
    )
    .select("id");
  if (brands.error) throw new Error(`brands: ${brands.error.message} (run migration 0004_analysis.sql first)`);

  const [promptTotal, activeTotal, modelTotal] = await Promise.all([
    db.from("prompts").select("id", { count: "exact", head: true }),
    db.from("prompts").select("id", { count: "exact", head: true }).eq("active", true),
    db.from("models").select("id", { count: "exact", head: true }).eq("active", true),
  ]);

  console.log(`Prompts: ${prompts.data.length} new, ${promptTotal.count ?? "?"} total, ${activeTotal.count ?? "?"} active`);
  console.log(`Models: ${models.data.length} free/manual upserted, ${legacy.data.length} paid set inactive, ${modelTotal.count ?? "?"} active`);
  console.log(`Brands: ${brands.data.length} tracked (AeroLeads is the target)`);
}

main().catch((err: unknown) => {
  console.error(`Seed failed: ${err instanceof Error ? err.message : String(err)}`);
  console.error("Did you run the latest migration in supabase/migrations/ (0003_truncation.sql) in the Supabase SQL Editor first?");
  process.exit(1);
});

/**
 * Seeds prompts and models into Supabase. Idempotent: safe to run repeatedly.
 *   npm run db:seed
 * Reads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * Uses its own client because lib/supabase/server.ts is "server-only" (Next.js only).
 */
import { createClient } from "@supabase/supabase-js";
import { PROMPT_SEEDS } from "../lib/mock-data";
import { MODEL_CONFIG } from "../lib/models";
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

  // Prompts: insert new ones by text; existing prompts keep any edits made in the app.
  const prompts = await db
    .from("prompts")
    .upsert(PROMPT_SEEDS.map(fromPromptInput), { onConflict: "text", ignoreDuplicates: true })
    .select("id");
  if (prompts.error) throw new Error(`prompts: ${prompts.error.message}`);

  // Models: upsert by OpenRouter id so names and flags stay current.
  const models = await db
    .from("models")
    .upsert(
      MODEL_CONFIG.map((m) => fromModelInput({ openrouterId: m.openrouterId, displayName: m.displayName, hasWebSearch: m.hasWebSearch, active: true })),
      { onConflict: "openrouter_id" },
    )
    .select("id");
  if (models.error) throw new Error(`models: ${models.error.message}`);

  const [promptTotal, modelTotal] = await Promise.all([
    db.from("prompts").select("id", { count: "exact", head: true }),
    db.from("models").select("id", { count: "exact", head: true }),
  ]);

  console.log(`Prompts: ${prompts.data.length} new, ${promptTotal.count ?? "?"} total`);
  console.log(`Models: ${models.data.length} upserted, ${modelTotal.count ?? "?"} total`);
}

main().catch((err: unknown) => {
  console.error(`Seed failed: ${err instanceof Error ? err.message : String(err)}`);
  console.error("Did you run supabase/migrations/0001_init.sql in the Supabase SQL Editor first?");
  process.exit(1);
});

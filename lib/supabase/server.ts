import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "./env";

let client: SupabaseClient | null = null;

/**
 * Server-only Supabase client with the service role key. Bypasses RLS, so it
 * must never reach the browser: the "server-only" import fails the build if it does.
 * Created lazily so mock mode works without Supabase variables.
 */
export function getServerClient(): SupabaseClient {
  client ??= createClient(requireEnv("NEXT_PUBLIC_SUPABASE_URL"), requireEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}

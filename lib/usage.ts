/**
 * Daily request counting for free limits. A model's usage today is its API
 * answers (responses) plus its classification and insight calls (model_calls),
 * counted from its provider's daily reset.
 */
import "server-only";
import { PROVIDER_PACING } from "./models";
import { getServerClient } from "./supabase/server";
import type { Model, Provider } from "./types";

/** Midnight in the given time zone, as a UTC instant. Daily quotas reset then. */
export function startOfDayIn(timeZone: string, now = new Date()): Date {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
      .formatToParts(now)
      .map((p) => [p.type, Number(p.value)]),
  );
  const wallAsUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  const offset = Math.round((wallAsUtc - now.getTime()) / 60_000) * 60_000;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day) - offset);
}

export function dayStartFor(provider: Provider): Date | null {
  return provider === "manual" ? null : startOfDayIn(PROVIDER_PACING[provider].dayResetZone);
}

/** Requests this model has used since its provider's daily reset. */
export async function requestsToday(model: Pick<Model, "id" | "provider">): Promise<number> {
  const since = dayStartFor(model.provider);
  if (!since) return 0;
  const db = getServerClient();
  const [answers, calls] = await Promise.all([
    db.from("responses").select("id", { count: "exact", head: true }).eq("model_id", model.id).eq("source", "api").neq("status", "skipped").gte("created_at", since.toISOString()),
    db.from("model_calls").select("id", { count: "exact", head: true }).eq("model_id", model.id).gte("created_at", since.toISOString()),
  ]);
  if (answers.error) throw new Error(`Couldn't count today's requests: ${answers.error.message}`);
  // Before migration 0004 the model_calls table doesn't exist; count answers only.
  const callCount = calls.error ? 0 : (calls.count ?? 0);
  return (answers.count ?? 0) + callCount;
}

/** Logs a classification or insight call so it counts toward the daily limit. */
export async function logModelCall(input: {
  modelId: string;
  runId: string | null;
  purpose: "classify" | "insight";
  status: "ok" | "error";
  tokensIn: number | null;
  tokensOut: number | null;
}) {
  const { error } = await getServerClient().from("model_calls").insert({
    model_id: input.modelId,
    run_id: input.runId,
    purpose: input.purpose,
    status: input.status,
    tokens_in: input.tokensIn,
    tokens_out: input.tokensOut,
  });
  if (error) throw new Error(`Couldn't log the model call: ${error.message}`);
}

/** When a provider's free daily limit next resets (its next midnight). */
export function nextResetFor(provider: Provider, now = new Date()): Date | null {
  if (provider === "manual") return null;
  const zone = PROVIDER_PACING[provider].dayResetZone;
  // 26h after today's midnight is always tomorrow there, even across a DST change.
  return startOfDayIn(zone, new Date(startOfDayIn(zone, now).getTime() + 26 * 3_600_000));
}

/** "OpenRouter resets 00:00 UTC (in 5h 12m)" lines for the providers given. */
export function resetLines(providers: Provider[], now = new Date()): string[] {
  const names: Record<Provider, string> = { openrouter: "OpenRouter", google: "Gemini (Google AI Studio)", groq: "Groq", manual: "Manual" };
  return [...new Set(providers)].flatMap((p) => {
    const at = nextResetFor(p, now);
    if (!at || p === "manual") return [];
    const mins = Math.max(0, Math.round((at.getTime() - now.getTime()) / 60_000));
    return [`${names[p]} resets at ${at.toISOString().replace(".000Z", "Z")} (${PROVIDER_PACING[p].dayResetZone} midnight, in ${Math.floor(mins / 60)}h ${mins % 60}m)`];
  });
}

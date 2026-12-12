/**
 * Run engine. A run is every active prompt x every active free API model.
 * processRun() works through tasks that have no response yet, so it is
 * resumable: call it again and it continues where it stopped.
 *
 * Free-only: models that aren't free are refused, and any OpenRouter call that
 * reports a cost above zero stops the run with "Paid usage detected".
 *
 * Used by the CLI (scripts/run.ts) and the API routes (app/api/runs).
 */
import "server-only";
import { CALL_TIMEOUT_MS, MAX_TRIES, PROVIDER_PACING } from "./models";
import { ask, ProviderError, refusalReason, type AskResult } from "./providers";
import { openRouterFreeRequestsLeft } from "./providers/openrouter";
import { getServerClient } from "./supabase/server";
import {
  COLUMNS,
  fromResponseInput,
  toModel,
  toRun,
  type ModelRow,
  type ResponseInput,
  type RunRow,
} from "./supabase/mappers";
import type { Model, Provider, ResponseStatus, Run, RunStatus } from "./types";

export const PAID_USAGE_ERROR = "Paid usage detected";
/** Free OpenRouter requests kept in reserve when budgeting a run. */
const OPENROUTER_RESERVE = 5;
const DRY_RUN_SIZE = 2;
/** Dry runs prefer providers with generous daily limits, sparing OpenRouter's 50/day. */
const DRY_RUN_PROVIDER_ORDER: Provider[] = ["google", "groq", "openrouter"];

export class RunBusyError extends Error {
  constructor(message = "Another worker is processing this run. Try again in a minute.") {
    super(message);
    this.name = "RunBusyError";
  }
}

export class RunNotFoundError extends Error {
  constructor() {
    super("Run not found.");
    this.name = "RunNotFoundError";
  }
}

export interface RunProgress {
  runId: string;
  status: RunStatus;
  isDryRun: boolean;
  total: number;
  done: number;
  ok: number;
  error: number;
  skipped: number;
  /** Tasks still without a response. */
  remaining: number;
  /** Run-level failure, e.g. "Paid usage detected". */
  runError: string | null;
}

export interface TaskEvent {
  model: string;
  prompt: string;
  status: ResponseStatus;
  latencyMs: number | null;
  error: string | null;
  truncated: boolean;
  done: number;
  total: number;
}

export interface ProcessOptions {
  /** Stop starting new tasks after this many API calls. */
  maxTasks?: number;
  /** Stop starting new tasks after this many milliseconds. */
  deadlineMs: number;
  onTask?: (event: TaskEvent) => void;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function db() {
  return getServerClient();
}

function fail(what: string, error: { message: string }): never {
  throw new Error(`Couldn't ${what}: ${error.message}`);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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

function pacingFor(provider: Provider) {
  return provider === "manual" ? null : PROVIDER_PACING[provider];
}

/** API requests this model has used since its provider's daily reset. */
export async function requestsToday(model: Model): Promise<number> {
  const pacing = pacingFor(model.provider);
  if (!pacing) return 0;
  const { count, error } = await db()
    .from("responses")
    .select("id", { count: "exact", head: true })
    .eq("model_id", model.id)
    .eq("source", "api")
    .neq("status", "skipped")
    .gte("created_at", startOfDayIn(pacing.dayResetZone).toISOString());
  if (error) fail("count today's requests", error);
  return count ?? 0;
}

async function loadRun(runId: string): Promise<Run & { lockedUntil: string | null }> {
  const { data, error } = await db().from("runs").select(COLUMNS.runs).eq("id", runId).maybeSingle();
  if (error) fail("load the run", error);
  if (!data) throw new RunNotFoundError();
  const row = data as unknown as RunRow;
  return { ...toRun(row), lockedUntil: row.locked_until };
}

async function loadModels(ids?: string[]): Promise<Model[]> {
  let query = db().from("models").select(COLUMNS.models).order("created_at");
  if (ids) query = query.in("id", ids);
  const { data, error } = await query;
  if (error) fail("load models", error);
  return ((data ?? []) as unknown as ModelRow[]).map(toModel);
}

async function loadPrompts(filter: { ids?: string[]; activeOnly?: boolean }): Promise<{ id: string; text: string }[]> {
  let query = db().from("prompts").select("id, text").order("created_at");
  if (filter.ids) query = query.in("id", filter.ids);
  if (filter.activeOnly) query = query.eq("active", true);
  const { data, error } = await query;
  if (error) fail("load prompts", error);
  return (data ?? []) as { id: string; text: string }[];
}

async function saveResponse(input: ResponseInput) {
  const { error } = await db()
    .from("responses")
    .upsert(fromResponseInput(input), { onConflict: "run_id,prompt_id,model_id", ignoreDuplicates: true });
  if (error) fail("save a response", error);
}

/** Counts API task outcomes for a run and how many tasks have none yet. */
async function tally(run: Run): Promise<Omit<RunProgress, "runId" | "status" | "isDryRun" | "runError">> {
  const [{ data, error }, prompts] = await Promise.all([
    db().from("responses").select("prompt_id, model_id, status").eq("run_id", run.id).eq("source", "api"),
    loadPrompts({ ids: run.promptIds }),
  ]);
  if (error) fail("count responses", error);
  const rows = (data ?? []) as { prompt_id: string | null; model_id: string; status: ResponseStatus }[];
  const count = (s: ResponseStatus) => rows.filter((r) => r.status === s).length;
  const answered = new Set(rows.map((r) => `${r.prompt_id}:${r.model_id}`));
  // Prompts deleted mid-run drop out of the remaining count.
  const remaining = prompts.reduce((n, p) => n + run.modelIds.filter((m) => !answered.has(`${p.id}:${m}`)).length, 0);
  return { total: run.totalTasks, done: rows.length, ok: count("ok"), error: count("error"), skipped: count("skipped"), remaining };
}

function progressOf(run: Run, counts: Awaited<ReturnType<typeof tally>>): RunProgress {
  return { runId: run.id, status: run.status, isDryRun: run.isDryRun, runError: run.error, ...counts };
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** True while some worker holds a run's lease. */
async function anyRunLocked(): Promise<boolean> {
  const { count, error } = await db()
    .from("runs")
    .select("id", { count: "exact", head: true })
    .gt("locked_until", new Date().toISOString());
  if (error) fail("check running runs", error);
  return (count ?? 0) > 0;
}

/**
 * Creates a run of all active prompts x active free API models
 * (dry run: 2 prompts x 2 models from different providers).
 */
export async function createRun({ dryRun }: { dryRun: boolean }): Promise<RunProgress> {
  if (await anyRunLocked()) throw new RunBusyError("A run is being processed right now. Wait for it to finish.");

  const models = (await loadModels()).filter((m) => m.active && m.provider !== "manual" && refusalReason(m) === null);
  if (models.length === 0) throw new Error("No active free API models. Run npm run db:seed first.");
  let prompts = await loadPrompts({ activeOnly: true });
  if (prompts.length === 0) throw new Error("No active prompts. Turn some on in the prompt bank.");

  let chosen = models;
  if (dryRun) {
    prompts = prompts.slice(0, DRY_RUN_SIZE);
    chosen = [];
    for (const provider of DRY_RUN_PROVIDER_ORDER) {
      const model = models.find((m) => m.provider === provider);
      if (model && chosen.length < DRY_RUN_SIZE) chosen.push(model);
    }
    if (chosen.length < DRY_RUN_SIZE) chosen = models.slice(0, DRY_RUN_SIZE);
  }

  const { data, error } = await db()
    .from("runs")
    .insert({
      status: "queued",
      total_tasks: prompts.length * chosen.length,
      done_tasks: 0,
      is_dry_run: dryRun,
      prompt_ids: prompts.map((p) => p.id),
      model_ids: chosen.map((m) => m.id),
    })
    .select(COLUMNS.runs)
    .single();
  if (error) fail("create the run", error);
  const run = toRun(data as unknown as RunRow);
  return progressOf(run, await tally(run));
}

/** Deletes a run's skipped tasks so the next processRun retries them. */
export async function resumeSkipped(runId: string): Promise<number> {
  const run = await loadRun(runId);
  if (run.error === PAID_USAGE_ERROR) throw new Error("This run stopped because paid usage was detected. Start a new run instead.");
  const { data, error } = await db().from("responses").delete().eq("run_id", runId).eq("status", "skipped").select("id");
  if (error) fail("reset skipped tasks", error);
  const reset = (data ?? []).length;
  if (reset > 0) {
    const update = await db().from("runs").update({ status: "running", finished_at: null }).eq("id", runId);
    if (update.error) fail("reopen the run", update.error);
  }
  return reset;
}

type CallOutcome =
  | { kind: "ok"; result: AskResult; attempts: number }
  | { kind: "error"; message: string; attempts: number }
  | { kind: "daily"; message: string; attempts: number }
  /** A per-minute wait would pass the deadline: leave the task for the next chunk. */
  | { kind: "deferred"; attempts: number };

/** One task with retries: per-minute 429s, 5xx and timeouts, max MAX_TRIES tries, honoring Retry-After. */
async function callWithRetry(model: Model, question: string, deadline: number): Promise<CallOutcome> {
  for (let attempt = 1; ; attempt++) {
    try {
      return { kind: "ok", result: await ask(model, question), attempts: attempt };
    } catch (e) {
      const err = e instanceof ProviderError ? e : new ProviderError("other", e instanceof Error ? e.message : String(e));
      if (err.kind === "daily_limit") return { kind: "daily", message: err.message, attempts: attempt };
      if (!err.retryable || attempt >= MAX_TRIES) {
        return { kind: "error", message: attempt > 1 ? `${err.message} (after ${attempt} tries)` : err.message, attempts: attempt };
      }
      const backoff = (err.kind === "rate_limit" ? 10_000 : 2_000) * 2 ** (attempt - 1);
      const wait = Math.min(60_000, err.retryAfterMs ?? backoff);
      if (Date.now() + wait > deadline) {
        if (err.kind === "rate_limit") return { kind: "deferred", attempts: attempt };
        return { kind: "error", message: `${err.message} (no time left to retry)`, attempts: attempt };
      }
      await sleep(wait);
    }
  }
}

/**
 * Processes tasks without a response, one request at a time per provider and
 * providers in parallel. Stops at the deadline or maxTasks; call again to continue.
 */
export async function processRun(runId: string, options: ProcessOptions): Promise<RunProgress> {
  const { deadlineMs, maxTasks = Number.POSITIVE_INFINITY, onTask } = options;
  const started = Date.now();
  const deadline = started + deadlineMs;
  const lockUntil = new Date(deadline + CALL_TIMEOUT_MS * MAX_TRIES + 60_000).toISOString();

  // Take the lease: only one worker per run, so no task is sent twice.
  const lease = await db()
    .from("runs")
    .update({ locked_until: lockUntil })
    .eq("id", runId)
    .or(`locked_until.is.null,locked_until.lt.${new Date(started).toISOString()}`)
    .select("id");
  if (lease.error) fail("lock the run", lease.error);
  if ((lease.data ?? []).length === 0) {
    await loadRun(runId); // throws RunNotFoundError if missing
    throw new RunBusyError();
  }

  const run = await loadRun(runId);
  let paidUsage = false;
  let finalProgress: RunProgress;
  try {
    if (run.status === "failed") return await finalize(runId, false);

    const [models, prompts, existing] = await Promise.all([
      loadModels(run.modelIds),
      loadPrompts({ ids: run.promptIds }),
      db().from("responses").select("prompt_id, model_id").eq("run_id", runId),
    ]);
    if (existing.error) fail("load responses", existing.error);
    const answered = new Set(((existing.data ?? []) as { prompt_id: string; model_id: string }[]).map((r) => `${r.prompt_id}:${r.model_id}`));

    // Prompt-major order, so every model advances together.
    const pending = prompts.flatMap((prompt) =>
      models.filter((model) => !answered.has(`${prompt.id}:${model.id}`)).map((model) => ({ prompt, model })),
    );
    if (pending.length > 0 && run.status !== "running") {
      const update = await db().from("runs").update({ status: "running", finished_at: null }).eq("id", runId);
      if (update.error) fail("start the run", update.error);
    }

    // Daily budgets: each model's own limit, plus OpenRouter's shared free allowance.
    const budget = new Map<string, number>();
    await Promise.all(
      models.map(async (m) => budget.set(m.id, m.dailyLimit === null ? Number.POSITIVE_INFINITY : m.dailyLimit - (await requestsToday(m)))),
    );
    const usesOpenRouter = pending.some((t) => t.model.provider === "openrouter");
    const openRouterLeft = usesOpenRouter ? await openRouterFreeRequestsLeft() : null;
    let openRouterBudget = openRouterLeft === null ? Number.POSITIVE_INFINITY : openRouterLeft - OPENROUTER_RESERVE;

    const dailyBlocked = new Map<string, string>();
    let done = answered.size;
    let calls = 0;

    const record = async (input: Omit<ResponseInput, "runId" | "source">, modelName: string, promptText: string) => {
      await saveResponse({ ...input, runId, source: "api" });
      done += 1;
      onTask?.({ model: modelName, prompt: promptText, status: input.status, latencyMs: input.latencyMs, error: input.error, truncated: input.truncated, done, total: run.totalTasks });
    };
    const skip = (task: (typeof pending)[number], reason: string) =>
      record(
        { promptId: task.prompt.id, modelId: task.model.id, status: "skipped", error: reason, rawText: "", citedUrls: [], latencyMs: null, tokensIn: null, tokensOut: null, truncated: false },
        task.model.displayName,
        task.prompt.text,
      );

    const providers = [...new Set(pending.map((t) => t.model.provider))];
    await Promise.all(
      providers.map(async (provider) => {
        const pacing = pacingFor(provider);
        const gapMs = pacing ? Math.ceil(60_000 / pacing.rpm) : 0;
        let lastCall = 0;

        for (const task of pending.filter((t) => t.model.provider === provider)) {
          if (paidUsage || Date.now() >= deadline || calls >= maxTasks) break;
          const { model, prompt } = task;

          const refusal = refusalReason(model);
          if (refusal) {
            await skip(task, refusal);
            continue;
          }
          const blocked = dailyBlocked.get(model.id);
          if (blocked) {
            await skip(task, blocked);
            continue;
          }
          if ((budget.get(model.id) ?? 0) <= 0) {
            await skip(task, `Daily limit reached (${model.dailyLimit} requests today for ${model.displayName}). Resume skipped tasks tomorrow.`);
            continue;
          }
          if (provider === "openrouter" && openRouterBudget <= 0) {
            await skip(task, "OpenRouter's free daily requests are used up for today. Resume skipped tasks tomorrow.");
            continue;
          }

          const wait = lastCall + gapMs - Date.now();
          if (wait > 0) await sleep(wait);
          if (paidUsage || Date.now() >= deadline) break;
          lastCall = Date.now();
          calls += 1;

          const outcome = await callWithRetry(model, prompt.text, deadline);
          budget.set(model.id, (budget.get(model.id) ?? 0) - outcome.attempts);
          if (provider === "openrouter") openRouterBudget -= outcome.attempts;

          const base = { promptId: prompt.id, modelId: model.id, citedUrls: [] as string[], latencyMs: null, tokensIn: null, tokensOut: null, truncated: false };
          if (outcome.kind === "deferred") break;
          if (outcome.kind === "daily") {
            const reason = `Daily limit reached at the provider: ${outcome.message}. Resume skipped tasks tomorrow.`;
            dailyBlocked.set(model.id, reason);
            await skip(task, reason);
            continue;
          }
          if (outcome.kind === "error") {
            await record({ ...base, status: "error", error: outcome.message, rawText: "" }, model.displayName, prompt.text);
            continue;
          }

          const { result } = outcome;
          await record(
            { ...base, status: "ok", error: null, rawText: result.text, citedUrls: result.citedUrls, latencyMs: result.latencyMs, tokensIn: result.tokensIn, tokensOut: result.tokensOut, truncated: result.truncated },
            model.displayName,
            prompt.text,
          );
          if (result.cost !== null && result.cost > 0) {
            // Free-only guard: stop everything and never call this model again.
            paidUsage = true;
            await db().from("models").update({ is_free: false, active: false }).eq("id", model.id);
          }
        }
      }),
    );
  } finally {
    // Always save progress and release the lease, even if a task threw.
    finalProgress = await finalize(runId, paidUsage);
  }
  return finalProgress;
}

/** Saves counts and status, and releases the lease. */
async function finalize(runId: string, paidUsage: boolean): Promise<RunProgress> {
  const run = await loadRun(runId);
  const counts = await tally(run);
  const status: RunStatus = paidUsage || run.status === "failed" ? "failed" : counts.remaining === 0 ? "completed" : "running";
  const finished = status === "completed" || status === "failed";
  const runError = paidUsage ? PAID_USAGE_ERROR : run.error;
  const { error } = await db()
    .from("runs")
    .update({
      status,
      done_tasks: counts.done,
      locked_until: null,
      error: runError,
      finished_at: finished ? (run.finishedAt ?? new Date().toISOString()) : null,
    })
    .eq("id", runId);
  if (error) fail("save run progress", error);
  return progressOf({ ...run, status, error: runError }, counts);
}

export interface ModelRunSummary {
  model: string;
  provider: Provider;
  ok: number;
  /** Answers that stopped at the output-token cap. */
  truncated: number;
  error: number;
  skipped: number;
  avgLatencyMs: number | null;
  usedToday: number;
  dailyLimit: number | null;
}

/** Per-model outcome counts for a run, plus today's usage against each daily limit. */
export async function summarizeRun(runId: string): Promise<ModelRunSummary[]> {
  const run = await loadRun(runId);
  const [models, { data, error }] = await Promise.all([
    loadModels(run.modelIds),
    db().from("responses").select("model_id, status, latency_ms, truncated").eq("run_id", runId).eq("source", "api"),
  ]);
  if (error) fail("load responses", error);
  const rows = (data ?? []) as { model_id: string; status: ResponseStatus; latency_ms: number | null; truncated: boolean }[];
  return Promise.all(
    models.map(async (m) => {
      const mine = rows.filter((r) => r.model_id === m.id);
      const latencies = mine.filter((r) => r.status === "ok" && r.latency_ms !== null).map((r) => r.latency_ms as number);
      return {
        model: m.displayName,
        provider: m.provider,
        ok: mine.filter((r) => r.status === "ok").length,
        truncated: mine.filter((r) => r.truncated).length,
        error: mine.filter((r) => r.status === "error").length,
        skipped: mine.filter((r) => r.status === "skipped").length,
        avgLatencyMs: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : null,
        usedToday: await requestsToday(m),
        dailyLimit: m.dailyLimit,
      };
    }),
  );
}

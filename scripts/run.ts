/**
 * CLI runner. Free models only; see CLAUDE.md.
 *   npm run radar:run -- --dry-run         2 prompts x 2 models
 *   npm run radar:run -- --dry-run --all-models   2 prompts x every active model
 *   npm run radar:run                      full run, loops until done
 *   npm run radar:run -- --resume <runId>  retries skipped tasks, then finishes the run
 *   npm run radar:run -- --resume <runId> --retry-errors   also retries failed tasks
 * Runs with the react-server condition so lib/ modules marked "server-only" load
 * outside Next.js (see package.json). Reads keys from .env.local; never prints them.
 */
import { DEFAULT_MAX_OUTPUT_TOKENS } from "../lib/models";
import { resetLines } from "../lib/usage";
import { createRun, processRun, requeueTasks, summarizeRun, type RunProgress, type TaskEvent } from "../lib/runner";

const CHUNK_MS = 10 * 60_000;

function parseArgs(argv: string[]) {
  const dryRun = argv.includes("--dry-run");
  const retryErrors = argv.includes("--retry-errors");
  const allModels = argv.includes("--all-models");
  const i = argv.indexOf("--resume");
  const resume = i >= 0 ? argv[i + 1] : undefined;
  if (i >= 0 && (!resume || resume.startsWith("--"))) {
    console.error("Usage: npm run radar:run -- --resume <runId>");
    process.exit(1);
  }
  if (dryRun && resume) {
    console.error("Use either --dry-run or --resume, not both.");
    process.exit(1);
  }
  return { dryRun, resume, retryErrors, allModels };
}

const pad = (value: string, width: number) => (value.length > width ? `${value.slice(0, width - 1)}…` : value.padEnd(width));
const secs = (ms: number | null) => (ms === null ? "-" : `${(ms / 1000).toFixed(1)}s`);

function logTask(e: TaskEvent) {
  const counter = `[${String(e.done).padStart(String(e.total).length)}/${e.total}]`;
  const detail = e.status === "ok" ? `${secs(e.latencyMs)}${e.truncated ? "  truncated" : ""}` : (e.error ?? "");
  console.log(`${counter} ${pad(e.model, 28)} ${pad(e.status, 8)} ${pad(e.prompt, 52)} ${detail}`);
}

function logProgress(p: RunProgress) {
  console.log(`\nRun ${p.runId}: ${p.status}. ${p.done}/${p.total} done (ok ${p.ok}, error ${p.error}, skipped ${p.skipped}), ${p.remaining} remaining.`);
  if (p.runError) console.log(`Stopped: ${p.runError}`);
}

async function printSummary(runId: string) {
  const rows = await summarizeRun(runId);
  const header = ["Model", "Provider", "OK", "Truncated", "Continued", "Error", "Skipped", "Avg latency", "Used today / limit"];
  const body = rows.map((r) => [r.model, r.provider, String(r.ok), String(r.truncated), String(r.continued), String(r.error), String(r.skipped), secs(r.avgLatencyMs), `${r.usedToday} / ${r.dailyLimit ?? "-"}`]);
  const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => (i >= 2 && i <= 7 ? c.padStart(widths[i]) : c.padEnd(widths[i]))).join("  ");
  console.log(`\n${line(header)}\n${widths.map((w) => "-".repeat(w)).join("  ")}`);
  for (const row of body) console.log(line(row));
}

async function main() {
  const { dryRun, resume, retryErrors, allModels } = parseArgs(process.argv.slice(2));
  console.log(`AI Visibility Radar runner: free models only, no system prompt, max ${DEFAULT_MAX_OUTPUT_TOKENS.toLocaleString("en-US")} output tokens (per-model exceptions in lib/models.ts).`);

  let runId: string;
  if (resume) {
    runId = resume;
    const reset = await requeueTasks(runId, retryErrors ? ["skipped", "error"] : ["skipped"]);
    console.log(`Resuming run ${runId}: ${reset} ${retryErrors ? "skipped or failed" : "skipped"} task${reset === 1 ? "" : "s"} queued again.`);
  } else {
    const created = await createRun({ dryRun, allModels });
    runId = created.runId;
    console.log(`Created ${dryRun ? "dry run" : "run"} ${runId} with ${created.total} tasks.`);
  }

  let progress: RunProgress;
  let lastDone = -1;
  for (;;) {
    progress = await processRun(runId, { deadlineMs: CHUNK_MS, onTask: logTask });
    if (progress.status !== "running" || progress.remaining === 0) break;
    if (progress.done === lastDone) {
      console.log("\nNo progress in the last chunk (providers are rate limiting). Re-run with --resume later.");
      break;
    }
    lastDone = progress.done;
  }
  logProgress(progress);
  await printSummary(runId);
  if (progress.skipped > 0) {
    console.log(`\nSkipped tasks hit a free daily limit. After the reset, continue with:\n  npm run radar:run -- --resume ${runId}`);
    for (const line of resetLines(["openrouter", "google", "groq"])) console.log(`  ${line}`);
  }
  if (progress.runError) process.exit(2);
}

main().catch((err: unknown) => {
  console.error(`Run failed: ${err instanceof Error ? err.message : String(err)}`);
  console.error("Did you run supabase/migrations/0002_runner.sql and npm run db:seed?");
  process.exit(1);
});

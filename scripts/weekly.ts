/**
 * The weekly pipeline, end to end, for GitHub Actions (.github/workflows/weekly-radar.yml)
 * or a terminal: create run -> process -> analyze -> insights. Free models only.
 *   npm run radar:weekly                         resume an unfinished run, else create one
 *   npm run radar:weekly -- --resume <runId>     continue that run (retries skipped tasks)
 *   npm run radar:weekly -- --analyze <runId>    analyze + insights only (e.g. after adding manual answers)
 * Stops cleanly at a free daily limit and prints the resume command and reset times.
 * Writes a Markdown summary to $GITHUB_STEP_SUMMARY when it is set.
 */
import { appendFileSync } from "node:fs";
import { analyzeRun } from "../lib/analysis/analyze";
import { generateInsights } from "../lib/insights";
import { createRun, processRun, requeueTasks, summarizeRun, type RunProgress } from "../lib/runner";
import { getServerClient } from "../lib/supabase/server";
import { resetLines } from "../lib/usage";

const CHUNK_MS = 10 * 60_000;
const lines: string[] = [];

function say(line = "") {
  console.log(line);
  lines.push(line);
}

function flushSummary() {
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, `${lines.join("\n")}\n`);
}

function arg(name: string): string | undefined {
  const argv = process.argv.slice(2);
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const value = argv[i + 1];
  if (!value || value.startsWith("--")) throw new Error(`Usage: npm run radar:weekly -- ${name} <runId>`);
  return value;
}

/** The newest official run that hasn't finished collecting answers, if any. */
async function unfinishedRun(): Promise<string | null> {
  const { data, error } = await getServerClient()
    .from("runs")
    .select("id, status")
    .eq("is_dry_run", false)
    .eq("is_pilot", false)
    .order("started_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(`Couldn't load runs: ${error.message}`);
  const latest = (data ?? [])[0] as { id: string; status: string } | undefined;
  if (!latest) return null;
  if (latest.status === "running" || latest.status === "queued") return latest.id;
  const skipped = await getServerClient().from("responses").select("id", { count: "exact", head: true }).eq("run_id", latest.id).eq("status", "skipped");
  return (skipped.count ?? 0) > 0 ? latest.id : null;
}

async function collect(runId: string): Promise<RunProgress> {
  let progress: RunProgress;
  let lastDone = -1;
  for (;;) {
    progress = await processRun(runId, { deadlineMs: CHUNK_MS });
    console.log(`  ${progress.done}/${progress.total} tasks (ok ${progress.ok}, error ${progress.error}, skipped ${progress.skipped})`);
    if (progress.status !== "running" || progress.remaining === 0 || progress.done === lastDone) return progress;
    lastDone = progress.done;
  }
}

async function analyze(runId: string): Promise<boolean> {
  let mentions = 0;
  let rejected = 0;
  const brands: string[] = [];
  for (;;) {
    const p = await analyzeRun(runId, { deadlineMs: CHUNK_MS });
    mentions += p.mentionsFound;
    rejected += p.rejectedClaims;
    brands.push(...p.newBrands);
    console.log(`  analyzed ${p.done}/${p.total}`);
    const left = p.pending + p.error;
    if (left === 0 || p.analyzedNow === 0) {
      say(`\n### Analysis\n\n- Analyzed: ${p.done}/${p.total} answers (${p.truncatedAnalyzed} truncated)\n- Mentions found: ${mentions}\n- LLM claims rejected: ${rejected}\n- New brands: ${brands.length ? brands.join(", ") : "none"}`);
      say(`- Calls today: ${p.calls.map((c) => `${c.model} ${c.used}/${c.limit ?? "-"}`).join(", ")}`);
      if (left > 0) {
        say(`\n${left} answers still need analysis (${p.stoppedReason ?? "no progress"}). Continue with \`npm run radar:weekly -- --analyze ${runId}\` after the reset:`);
        for (const l of resetLines(["groq", "google"])) say(`- ${l}`);
        return false;
      }
      return true;
    }
  }
}

async function main() {
  const analyzeOnly = arg("--analyze");
  const resume = arg("--resume");
  say("## AI Visibility Radar: weekly run\n");

  let runId = analyzeOnly ?? resume ?? (await unfinishedRun());
  if (!analyzeOnly) {
    if (runId) {
      const reset = await requeueTasks(runId, ["skipped"]);
      say(`Continuing run \`${runId}\` (${reset} skipped tasks queued again).`);
    } else {
      const created = await createRun({ dryRun: false });
      runId = created.runId;
      say(`Created run \`${runId}\` with ${created.total} tasks.`);
    }
    const progress = await collect(runId);
    const rows = await summarizeRun(runId);
    say("\n| Model | OK | Truncated | Continued | Error | Skipped | Used today / limit |\n|---|---|---|---|---|---|---|");
    for (const r of rows) say(`| ${r.model} | ${r.ok} | ${r.truncated} | ${r.continued} | ${r.error} | ${r.skipped} | ${r.usedToday} / ${r.dailyLimit ?? "-"} |`);
    if (progress.runError) {
      say(`\nStopped: ${progress.runError}`);
      flushSummary();
      process.exit(2);
    }
    if (progress.remaining > 0 || progress.skipped > 0) {
      say(`\nPaused at a free daily limit. Continue after the reset with \`npm run radar:weekly -- --resume ${runId}\` (or the workflow's "resume" input):`);
      for (const l of resetLines(["openrouter", "google", "groq"])) say(`- ${l}`);
      flushSummary();
      return;
    }
  }

  if (!runId) throw new Error("No run to analyze.");
  if (await analyze(runId)) {
    const s = await generateInsights(runId, { deadlineMs: CHUNK_MS });
    say(`\n### Insights\n\n- Rule-based cards: ${s.ruleCards}\n- Free-model ideas kept: ${s.ideasKept}, dropped: ${s.ideasDropped}, skipped: ${s.ideasSkipped}`);
  }
  flushSummary();
}

main().catch((err: unknown) => {
  say(`\nFailed: ${err instanceof Error ? err.message : String(err)}`);
  flushSummary();
  process.exit(1);
});

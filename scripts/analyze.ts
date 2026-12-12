/**
 * CLI analysis. Free models only (Groq Qwen first, Gemini Flash Lite fallback).
 *   npm run radar:analyze -- --run <runId>   analyze a run, then generate insights
 *   npm run radar:analyze                    the latest completed full run
 *   --no-insights                            skip insight generation
 *   --insights-only                          regenerate insights for an analyzed run
 * Resumable: only answers still pending (or that failed) are analyzed, so run it
 * again to continue after a stop. Reads keys from .env.local; never prints them.
 */
import { analyzeRun, type AnalysisProgress, type AnalyzeEvent } from "../lib/analysis/analyze";
import { generateInsights } from "../lib/insights";
import { getServerClient } from "../lib/supabase/server";

const CHUNK_MS = 10 * 60_000;

function parseArgs(argv: string[]) {
  const i = argv.indexOf("--run");
  const run = i >= 0 ? argv[i + 1] : undefined;
  if (i >= 0 && (!run || run.startsWith("--"))) {
    console.error("Usage: npm run radar:analyze -- --run <runId>");
    process.exit(1);
  }
  return { run, insights: !argv.includes("--no-insights"), insightsOnly: argv.includes("--insights-only") };
}

async function latestFullRun(): Promise<string> {
  const { data, error } = await getServerClient().from("runs").select("id").eq("is_dry_run", false).order("started_at", { ascending: false }).limit(1);
  if (error) throw new Error(`Couldn't find runs: ${error.message}`);
  if (!data?.[0]) throw new Error("No full runs yet. Start one with npm run radar:run.");
  return (data[0] as { id: string }).id;
}

const pad = (value: string, width: number) => (value.length > width ? `${value.slice(0, width - 1)}…` : value.padEnd(width));

function logAnswer(e: AnalyzeEvent) {
  const counter = `[${String(e.done).padStart(String(e.total).length)}/${e.total}]`;
  const detail = e.status === "done" ? `${e.brands} brand${e.brands === 1 ? "" : "s"}${e.rejected ? `, ${e.rejected} claim${e.rejected === 1 ? "" : "s"} rejected` : ""}` : `error: ${e.note ?? ""}`;
  console.log(`${counter} ${pad(e.model, 28)} ${pad(e.prompt, 50)} ${detail}`);
}

function printSummary(p: AnalysisProgress, totals: { analyzed: number; mentions: number; rejected: number; byReason: Record<string, number>; newBrands: string[] }) {
  console.log(`\nRun ${p.runId}`);
  console.log(`  Analyzed:                ${p.done}/${p.total} answers (${totals.analyzed} this time), ${p.pending} pending, ${p.error} failed`);
  console.log(`  Truncated (analyzed):    ${p.truncatedAnalyzed} answers stopped at the output cap; late-listed brands may be missing`);
  console.log(`  Mentions found:          ${totals.mentions}`);
  const reasons = Object.entries(totals.byReason).map(([k, v]) => `${k.replace(/_/g, " ")} ${v}`).join(", ");
  console.log(`  LLM claims rejected:     ${totals.rejected}${reasons ? ` (${reasons})` : ""}`);
  console.log(`  New brands discovered:   ${totals.newBrands.length}${totals.newBrands.length ? ` (${totals.newBrands.join(", ")})` : ""}`);
  console.log("  Calls used vs daily limits:");
  for (const c of p.calls) console.log(`    ${pad(c.model, 30)} ${c.provider.padEnd(8)} ${String(c.callsNow).padStart(3)} this time, ${c.used} / ${c.limit ?? "-"} used today`);
  if (p.stoppedReason) console.log(`  Stopped: ${p.stoppedReason}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const runId = args.run ?? (await latestFullRun());
  console.log(`AI Visibility Radar analysis: run ${runId}. Free models only; rule-based detection, free-model classification, verified.`);

  if (!args.insightsOnly) {
    const totals = { analyzed: 0, mentions: 0, rejected: 0, byReason: {} as Record<string, number>, newBrands: [] as string[] };
    let progress: AnalysisProgress;
    for (;;) {
      progress = await analyzeRun(runId, { deadlineMs: CHUNK_MS, onAnswer: logAnswer });
      totals.analyzed += progress.analyzedNow;
      totals.mentions += progress.mentionsFound;
      totals.rejected += progress.rejectedClaims;
      for (const [k, v] of Object.entries(progress.rejectedByReason)) totals.byReason[k] = (totals.byReason[k] ?? 0) + (v ?? 0);
      totals.newBrands.push(...progress.newBrands);
      const more = progress.pending + progress.error > 0;
      // Keep going in chunks while progress is made; stop on daily limits or no progress.
      if (!more || progress.analyzedNow === 0 || progress.stoppedReason?.startsWith("Free daily limits")) break;
      if (progress.stoppedReason?.startsWith("Rate limited")) await new Promise((r) => setTimeout(r, 60_000));
    }
    printSummary(progress, totals);
    if (progress.pending + progress.error > 0) {
      console.log("\nSome answers aren't analyzed yet. Run the same command again to continue (insights wait until then).");
      return;
    }
  }

  if (args.insights || args.insightsOnly) {
    console.log("\nGenerating insights (rule-based, plus up to 10 free-model ideas with verified evidence)…");
    const s = await generateInsights(runId, { deadlineMs: CHUNK_MS, onIdea: (line) => console.log(`  idea kept: ${line}`) });
    console.log(`  Rule-based cards:  ${s.ruleCards}`);
    console.log(`  Gaps considered:   ${s.gapsConsidered}`);
    console.log(`  Ideas kept:        ${s.ideasKept}, dropped ${s.ideasDropped}, skipped ${s.ideasSkipped}`);
    for (const r of s.dropReasons) console.log(`    dropped: ${r}`);
    for (const c of s.calls) console.log(`  ${pad(c.model, 30)} ${String(c.callsNow).padStart(3)} calls, ${c.remaining} left today (limit ${c.limit ?? "-"})`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

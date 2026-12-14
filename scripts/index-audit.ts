/**
 * Radar Actions, module 1: Index Health Audit of aeroleads.com (outside-in).
 *   npm run actions:index-audit                 sample 300 URLs, save to Supabase + snapshot
 *   npm run actions:index-audit -- --sample 50  smaller sample (max 300)
 *   --no-db                                     snapshot only (no Supabase write)
 * Respects robots.txt, at most 1 request per second, clear user agent. Never
 * tries to get past bot protection. Writes content/index-audit/latest.json,
 * which the page shows when Supabase has no audit yet. Never prints keys.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { runInMemory } from "../lib/actions/index-audit/audit";
import { USER_AGENT } from "../lib/actions/index-audit/fetcher";
import { pct } from "../lib/format";
import { AuditTablesMissingError, appendAuditLog, assertTables, saveCompletedAudit } from "../lib/actions/index-audit/store";
import { RunLog } from "../lib/actions/run-log";

const SNAPSHOT = path.join(process.cwd(), "content/index-audit/latest.json");

function parseArgs(argv: string[]) {
  const unknown = argv.filter((a, n) => !["--sample", "--no-db"].includes(a) && argv[n - 1] !== "--sample");
  if (unknown.length) {
    console.error(`Unknown option ${unknown[0]}. Use --sample N (1–300) and/or --no-db.`);
    process.exit(1);
  }
  const i = argv.indexOf("--sample");
  const sample = i >= 0 ? Number(argv[i + 1]) : undefined;
  if (i >= 0 && (!Number.isInteger(sample) || sample! < 1 || sample! > 300)) {
    console.error("--sample must be a whole number from 1 to 300.");
    process.exit(1);
  }
  return { sample, db: !argv.includes("--no-db") };
}

async function dbReady(): Promise<boolean> {
  try {
    await assertTables();
    return true;
  } catch (err) {
    if (err instanceof AuditTablesMissingError) console.warn(`\n${err.message}\nContinuing: results go to the snapshot file only.\n`);
    else console.warn(`\nSupabase unavailable (${err instanceof Error ? err.message : err}). Snapshot only.\n`);
    return false;
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const useDb = args.db && process.env.NEXT_PUBLIC_SUPABASE_URL ? await dbReady() : false;
  console.log(`Index Health Audit · user agent: ${USER_AGENT}\n`);

  const runLog = new RunLog((m) => console.log(m));
  const { prepared, checks, result, report } = await runInMemory({
    sample: args.sample,
    log: runLog.add,
    onPage: (c, i, total) => {
      const detail = c.status === "done" ? `${c.httpStatus}${c.redirectChain.length ? ` after ${c.redirectChain.length} redirect(s)` : ""}, ${c.wordCount ?? "–"} words, ${c.responseMs} ms` : c.status;
      runLog.add(`[${String(i + 1).padStart(3)}/${total}] ${c.section} ${c.url} ${detail}`);
    },
  });
  runLog.add(`Audit finished: ${report.sampled} sampled, ${report.readable} readable, ${report.challenged} bot challenges, ${report.errors} errors.`);
  result.meta.log = runLog.stored();

  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  console.log(`\nSnapshot written: content/index-audit/latest.json`);
  if (useDb) {
    await saveCompletedAudit(prepared, checks, result);
    await appendAuditLog(result.meta.id, result.meta.log ?? [], true);
    console.log(`Saved to Supabase: audit ${result.meta.id} (${prepared.pool.length} pool URLs, ${checks.length} checked).`);
  }

  console.log(`\nSections:`);
  for (const s of result.meta.sections) console.log(`  ${s.name.padEnd(22)} files ${s.filesRead}/${s.filesListed} read, ${s.urlsInFilesRead} URLs in files read, ~${s.estimatedUrls} total${s.exact ? " (exact)" : " (estimate)"}, sampled ${s.sampled}`);
  console.log(`\nPages sampled ${report.sampled}, got a response ${report.responded}, readable ${report.readable}, bot challenge ${report.challenged}, robots-blocked ${report.robotsBlocked}, errors ${report.errors}`);
  console.log(`\nIssues:`);
  for (const r of report.rows) if (r.affected) console.log(`  ${r.def.label.padEnd(70)} ${String(r.affected).padStart(4)} / ${r.of} (${pct(r.share)})`);
  if (result.meta.error) console.log(`\nWarning: ${result.meta.error}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

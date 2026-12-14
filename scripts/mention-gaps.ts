/**
 * Radar Actions, module 2: Mention Gap Finder.
 *   npm run actions:mention-gaps            search (≤20 Serper queries, US), fetch pages, rank, draft pitches
 *   npm run actions:mention-gaps -- --upload  store the last local run in Supabase (no new searches or model calls)
 *   npm run actions:mention-gaps -- --rerank  re-tag vendor sites and re-rank the last local run (no new searches;
 *                                             drafts pitches only for pages new to the top 20), then store it
 * Writes content/mention-gaps/latest.json (public: pages and counts) and
 * .private/mention-gaps-latest.json (git-ignored: authors, contact links, drafts).
 * Respects robots.txt, 1 request/second per site, clear user agent, no bypassing bot checks.
 * Nothing is sent. Never prints keys.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PRIVATE_FILE } from "../lib/actions/mention-gaps/read";
import { draftPitch, loadPitchModels, loadToolKeys, rankPages, runInMemory, tagVendor } from "../lib/actions/mention-gaps/run";
import { GapTablesMissingError, assertTables, deleteRun, saveRun } from "../lib/actions/mention-gaps/store";
import { logLine } from "../lib/actions/run-log";
import type { GapPrivate, GapResult } from "../lib/actions/mention-gaps/types";

const SNAPSHOT = path.join(process.cwd(), "content/mention-gaps/latest.json");

async function tablesReady(): Promise<boolean> {
  try {
    await assertTables();
    return true;
  } catch (err) {
    console.warn(`\n${err instanceof GapTablesMissingError ? err.message : `Supabase unavailable: ${err instanceof Error ? err.message : err}`}\nResults stay in the local files; run with --upload after the migration.\n`);
    return false;
  }
}

const FLAGS = ["--upload", "--rerank"];

async function readLocal() {
  const result = JSON.parse(await readFile(SNAPSHOT, "utf8")) as GapResult;
  const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; privates: GapPrivate[] };
  if (local.runId !== result.meta.id) throw new Error("The private file and the snapshot are from different runs.");
  return { result, privates: local.privates };
}

async function writeLocal(result: GapResult, privates: GapPrivate[]) {
  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  await mkdir(path.dirname(PRIVATE_FILE), { recursive: true });
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, privates }, null, 1)}\n`);
}

/** Re-tags vendor sites by domain and re-ranks; drafts pitches only where a new top-20 page has none. */
async function rerank() {
  const { result, privates } = await readLocal();
  const lines: string[] = [];
  const log = (m: string) => (console.log(m), lines.push(m));
  const toolKeys = await loadToolKeys(log);
  const retagged = result.pages.map((p) => ({ ...p, ...tagVendor({ host: p.host, ownProduct: p.vendorBlog && (p.vendorReason ?? "lists own product") === "lists own product" }, toolKeys) }));
  const ranked = rankPages(retagged);
  const priv = new Map(privates.map((p) => [p.url, p]));
  const top = ranked.filter((p) => p.rank !== null).sort((a, b) => a.rank! - b.rank!);
  log(`Re-ranked: ${top.filter((p) => !p.vendorBlog).length} independent and ${top.filter((p) => p.vendorBlog).length} vendor pages in the top ${top.length}.`);
  const missing = top.filter((p) => (priv.get(p.url)?.pitchStatus ?? "none") === "none");
  if (missing.length) {
    const classifiers = await loadPitchModels();
    const deadline = Date.now() + 30 * 60_000;
    for (const page of missing) {
      const out = await draftPitch(page, priv.get(page.url)!, result.meta.facts, classifiers, deadline);
      const final = out === "deferred" || out === "exhausted" ? { ...priv.get(page.url)!, pitchStatus: "skipped" as const, pitchNote: out === "exhausted" ? "Free model limits used up for today." : "Ran out of time." } : out;
      priv.set(page.url, final);
      log(`  pitch #${page.rank} ${page.host}: ${final.pitchStatus}${final.pitchNote ? ` (${final.pitchNote})` : ""}`);
    }
  }
  const next: GapResult = { meta: { ...result.meta, log: [...(result.meta.log ?? []), ...lines.map((l) => logLine(`rerank: ${l}`))] }, pages: ranked };
  await writeLocal(next, [...priv.values()]);
  console.log("Wrote the local files.");
  if (await tablesReady()) {
    await deleteRun(next.meta.id);
    await saveRun(next, [...priv.values()]);
    console.log(`Saved to Supabase: run ${next.meta.id}.`);
  }
  for (const p of top.slice(0, 10)) console.log(`  #${p.rank} [${p.score}] ${p.vendorBlog ? `vendor (${p.vendorReason})` : "independent"} ${p.host} | ${p.title}`);
}

async function main() {
  const unknown = process.argv.slice(2).filter((a) => !FLAGS.includes(a));
  if (unknown.length) throw new Error(`Unknown option ${unknown[0]}. Use ${FLAGS.join(" or ")}, or no option for a full run.`);
  if (process.argv.includes("--rerank")) return rerank();
  if (process.argv.includes("--upload")) {
    const { result, privates } = await readLocal();
    await assertTables();
    await deleteRun(result.meta.id); // replaces an earlier upload of the same run
    await saveRun(result, privates);
    console.log(`Uploaded run ${result.meta.id}: ${result.pages.length} pages, ${privates.length} contact records.`);
    return;
  }
  const useDb = await tablesReady();
  const { result, privates } = await runInMemory((m) => console.log(m));
  await writeLocal(result, privates);
  console.log(`\nWrote content/mention-gaps/latest.json (public) and .private/mention-gaps-latest.json (admin only, git-ignored).`);
  if (useDb) {
    await saveRun(result, privates);
    console.log(`Saved to Supabase: run ${result.meta.id}.`);
  }
  const ok = result.pages.filter((p) => p.fetchStatus === "ok");
  const missing = ok.filter((p) => !p.aeroleadsPresent && p.competitors.length > 0);
  console.log(`\nSearches ${result.meta.queriesUsed}, results ${result.meta.resultsSeen}, pages fetched ${result.pages.length}, readable ${ok.length}, competitor pages without AeroLeads ${missing.length}, with AeroLeads ${ok.filter((p) => p.aeroleadsPresent).length}`);
  const priv = new Map(privates.map((p) => [p.url, p]));
  console.log(`\nTop opportunities:`);
  for (const p of result.pages.filter((x) => x.rank !== null).sort((a, b) => a.rank! - b.rank!)) {
    const d = priv.get(p.url);
    console.log(`  #${p.rank} [${p.score}] ${p.pageType} pos ${p.bestPosition} ${p.url}\n      ${p.title}\n      competitors: ${p.competitors.join(", ")} | author: ${d?.author ?? "—"} | contact: ${d?.contactUrl ?? d?.writeForUsUrl ?? "—"} | pitch: ${d?.pitchStatus}${d?.pitchNote ? ` (${d.pitchNote})` : ""}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

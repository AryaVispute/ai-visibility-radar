/**
 * Radar Actions, module 2: Mention Gap Finder.
 *   npm run actions:mention-gaps            search (≤20 Serper queries, US), fetch pages, rank, draft pitches
 *   npm run actions:mention-gaps -- --upload  store the last local run in Supabase (no new searches or model calls)
 * Writes content/mention-gaps/latest.json (public: pages and counts) and
 * .private/mention-gaps-latest.json (git-ignored: authors, contact links, drafts).
 * Respects robots.txt, 1 request/second per site, clear user agent, no bypassing bot checks.
 * Nothing is sent. Never prints keys.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PRIVATE_FILE } from "../lib/actions/mention-gaps/read";
import { runInMemory } from "../lib/actions/mention-gaps/run";
import { GapTablesMissingError, assertTables, saveRun } from "../lib/actions/mention-gaps/store";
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

async function main() {
  if (process.argv.includes("--upload")) {
    const result = JSON.parse(await readFile(SNAPSHOT, "utf8")) as GapResult;
    const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; privates: GapPrivate[] };
    if (local.runId !== result.meta.id) throw new Error("The private file and the snapshot are from different runs.");
    await assertTables();
    await saveRun(result, local.privates);
    console.log(`Uploaded run ${result.meta.id}: ${result.pages.length} pages, ${local.privates.length} contact records.`);
    return;
  }
  const useDb = await tablesReady();
  const { result, privates } = await runInMemory((m) => console.log(m));
  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  await mkdir(path.dirname(PRIVATE_FILE), { recursive: true });
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, privates }, null, 1)}\n`);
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

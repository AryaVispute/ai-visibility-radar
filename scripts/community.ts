/**
 * Radar Actions, module 3: Community Radar.
 *   npm run actions:community             ≤15 Serper searches (US, past 6 months) on reddit.com and quora.com,
 *                                         rank threads, draft replies with free models
 *   npm run actions:community -- --upload store the last local run in Supabase (no new searches or model calls)
 *   npm run actions:community -- --redraft re-apply the current rules to the last local run (no searches), then draft
 *                                          replies only where a top thread has no passing draft
 *   npm run actions:community -- --resolve-links  replace Google redirect links in the last local run with direct
 *                                          reddit.com / quora.com URLs (≤15 exact-title searches); drop the rest
 * Uses only Google's title, snippet, URL and date: Reddit and Quora pages are never fetched.
 * Writes content/community/latest.json (public: threads and counts) and
 * .private/community-latest.json (git-ignored: reply drafts). Nothing is posted. Never prints keys.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PRIVATE_FILE } from "../lib/actions/community/read";
import { draftReply, emptyDraft, resolveRedirects, runInMemory } from "../lib/actions/community/run";
import { MAX_SEARCHES, isOnTopic, rankThreads, reassess } from "../lib/actions/community/threads";
import { loadPitchModels } from "../lib/actions/mention-gaps/run";
import { logLine } from "../lib/actions/run-log";
import { CommunityTablesMissingError, assertTables, deleteRun, saveRun } from "../lib/actions/community/store";
import type { CommunityResult, ThreadDraft } from "../lib/actions/community/types";

const SNAPSHOT = path.join(process.cwd(), "content/community/latest.json");
const FLAGS = ["--upload", "--redraft", "--resolve-links"];

async function readLocal() {
  const result = JSON.parse(await readFile(SNAPSHOT, "utf8")) as CommunityResult;
  const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; drafts: ThreadDraft[] };
  if (local.runId !== result.meta.id) throw new Error("The private file and the snapshot are from different runs.");
  return { result, drafts: local.drafts };
}

async function redraft() {
  const { result, drafts } = await readLocal();
  const now = new Date(result.meta.startedAt);
  const lines: string[] = [];
  const kept = result.threads.filter((t) => isOnTopic(t.title, t.snippet));
  const dropped = result.threads.filter((t) => !isOnTopic(t.title, t.snippet));
  result.meta.excluded = [...result.meta.excluded, ...dropped.map((t) => ({ url: t.url, reason: `off-topic: "${t.title.slice(0, 60)}"` }))];
  result.threads = rankThreads(kept.map((t) => reassess(t, now)));
  lines.push(logLine(`redraft: rules re-applied, ${dropped.length} off-topic threads dropped, ${result.threads.filter((t) => t.rank !== null).length} ranked`));
  const byUrl = new Map(drafts.filter((d) => kept.some((t) => t.url === d.url)).map((d) => [d.url, d]));
  for (const t of result.threads) if (!byUrl.has(t.url)) byUrl.set(t.url, emptyDraft(t.url));
  const todo = result.threads.filter((t) => t.rank !== null && byUrl.get(t.url)?.status !== "ok").sort((a, b) => a.rank! - b.rank!);
  console.log(`${dropped.length} off-topic threads dropped. Drafting ${todo.length} replies.`);
  const classifiers = await loadPitchModels();
  const deadline = Date.now() + 45 * 60_000;
  for (const t of todo) {
    const out = await draftReply(t, result.meta.facts, classifiers, deadline);
    const d = out === "deferred" || out === "exhausted" ? { ...emptyDraft(t.url), status: "skipped" as const, note: out === "exhausted" ? "Free model limits used up for today." : "Ran out of time." } : out;
    byUrl.set(t.url, d);
    const line = `redraft #${t.rank} ${t.community ?? t.platform}: ${d.status}${d.note ? ` (${d.note})` : ""}`;
    console.log(`  ${line}`);
    lines.push(logLine(line));
  }
  result.meta.log = [...result.meta.log, ...lines];
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, drafts: [...byUrl.values()] }, null, 1)}\n`);
  console.log("Wrote the local files. Store them with --upload.");
}

async function resolveLinks() {
  const { result, drafts } = await readLocal();
  const lines: string[] = [];
  const log = (m: string) => {
    console.log(m);
    lines.push(logLine(m));
  };
  const r = await resolveRedirects(result.threads, MAX_SEARCHES, new Date(result.meta.startedAt), log);
  const urls = new Set(r.threads.map((t) => t.url));
  const byUrl = new Map<string, ThreadDraft>();
  for (const d of drafts) {
    const url = r.resolved.get(d.url) ?? d.url;
    if (!urls.has(url)) continue;
    const prev = byUrl.get(url);
    if (!prev || (prev.status !== "ok" && d.status === "ok")) byUrl.set(url, { ...d, url });
  }
  for (const t of r.threads) if (!byUrl.has(t.url)) byUrl.set(t.url, emptyDraft(t.url));
  result.threads = r.threads;
  result.meta.excluded = [...result.meta.excluded, ...r.dropped];
  // queriesUsed stays the run's own searches (≤15); the lookups are a separate step, counted in the log.
  result.meta.log = [...result.meta.log, ...lines];
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, drafts: [...byUrl.values()] }, null, 1)}\n`);
  const top = r.threads.filter((t) => t.rank !== null);
  console.log(`${r.threads.length} threads kept, ${top.length} ranked, ${top.filter((t) => byUrl.get(t.url)?.status !== "ok").length} need a draft (run --redraft), then --upload.`);
}

async function tablesReady(): Promise<boolean> {
  try {
    await assertTables();
    return true;
  } catch (err) {
    console.warn(`\n${err instanceof CommunityTablesMissingError ? err.message : `Supabase unavailable: ${err instanceof Error ? err.message : err}`}\nResults stay in the local files; run with --upload after the migration.\n`);
    return false;
  }
}

async function main() {
  const unknown = process.argv.slice(2).filter((a) => !FLAGS.includes(a));
  if (unknown.length) throw new Error(`Unknown option ${unknown[0]}. Use --upload, --redraft or --resolve-links, or no option for a full run.`);
  if (process.argv.includes("--redraft")) return redraft();
  if (process.argv.includes("--resolve-links")) return resolveLinks();
  if (process.argv.includes("--upload")) {
    const { result, drafts } = await readLocal();
    const local = { drafts };
    if (!result.threads.length) throw new Error("The local snapshot has no threads. Run npm run actions:community first.");
    await assertTables();
    await deleteRun(result.meta.id); // replaces an earlier upload of the same run
    await saveRun(result, local.drafts);
    console.log(`Uploaded run ${result.meta.id}: ${result.threads.length} threads, ${local.drafts.length} draft records.`);
    return;
  }
  const useDb = await tablesReady();
  const { result, drafts } = await runInMemory((m) => console.log(m));
  await mkdir(path.dirname(SNAPSHOT), { recursive: true });
  await writeFile(SNAPSHOT, `${JSON.stringify(result, null, 1)}\n`);
  await mkdir(path.dirname(PRIVATE_FILE), { recursive: true });
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, drafts }, null, 1)}\n`);
  console.log(`\nWrote content/community/latest.json (public) and .private/community-latest.json (drafts, admin only, git-ignored).`);
  if (useDb) {
    await saveRun(result, drafts);
    console.log(`Saved to Supabase: run ${result.meta.id}.`);
  }
  const d = new Map(drafts.map((x) => [x.url, x]));
  console.log(`\nSearches ${result.meta.queriesUsed}, results ${result.meta.resultsSeen}, threads ${result.threads.length}\n\nTop threads:`);
  for (const t of result.threads.filter((x) => x.rank !== null).sort((a, b) => a.rank! - b.rank!)) {
    console.log(`  #${t.rank} [${t.score}] ${t.platform} ${t.community ?? ""} ${t.intent} | ${t.title}\n      ${t.dateText}${t.comments !== null ? `, ${t.comments}+ comments` : ""} | named: ${t.competitors.join(", ") || "none"}${t.aeroleadsNamed ? ", AeroLeads" : ""} | draft: ${d.get(t.url)?.status}${d.get(t.url)?.note ? ` (${d.get(t.url)!.note})` : ""}\n      ${t.url.slice(0, 120)}`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

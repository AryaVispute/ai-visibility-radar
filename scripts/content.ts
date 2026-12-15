/**
 * Radar Actions, module 4: Content Engine.
 *   npm run actions:content              signals (≤12 Google searches with People also ask + related, ≤6 YouTube
 *                                        searches + 1 stats call, Community threads, radar gap questions) → topics →
 *                                        drafts for the top 5 topics in 4 formats, with free models
 *   npm run actions:content -- --upload  store the last local run in Supabase (no searches or model calls)
 *   npm run actions:content -- --redraft draft again where a top topic's draft didn't pass (no searches)
 *   npm run actions:content -- --regroup re-apply the current topic rules to the last local run's signals (no searches);
 *                                        drafts stay for topics still in the top 5, new top topics get empty drafts
 *   npm run actions:content -- --schedule a full run that must save to Supabase (the daily GitHub Actions job)
 * Writes content/content-engine/latest.json (public: signals, topics, scores, weights) and
 * .private/content-latest.json (git-ignored: drafts). Nothing is posted. Never prints keys.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PRIVATE_FILE, SNAPSHOT_FILE } from "../lib/actions/content/read";
import { draftAll, emptyDraft, localDraftId, runInMemory } from "../lib/actions/content/run";
import { buildTopics, readSignal } from "../lib/actions/content/topics";
import { DRAFT_FORMATS } from "../lib/actions/content/types";
import { ContentTablesMissingError, assertTables, deleteRun, runHasReviews, saveRun } from "../lib/actions/content/store";
import type { ContentDraft, ContentResult } from "../lib/actions/content/types";
import { logLine } from "../lib/actions/run-log";

const FLAGS = ["--upload", "--redraft", "--regroup", "--schedule"];

async function readLocal() {
  const result = JSON.parse(await readFile(SNAPSHOT_FILE, "utf8")) as ContentResult;
  const local = JSON.parse(await readFile(PRIVATE_FILE, "utf8")) as { runId: string; drafts: ContentDraft[] };
  if (local.runId !== result.meta.id) throw new Error("The private file and the snapshot are from different runs.");
  return { result, drafts: local.drafts };
}

async function writeLocal(result: ContentResult, drafts: ContentDraft[]) {
  await mkdir(path.dirname(SNAPSHOT_FILE), { recursive: true });
  await writeFile(SNAPSHOT_FILE, `${JSON.stringify(result, null, 1)}\n`);
  await mkdir(path.dirname(PRIVATE_FILE), { recursive: true });
  await writeFile(PRIVATE_FILE, `${JSON.stringify({ runId: result.meta.id, drafts }, null, 1)}\n`);
}

async function upload(result: ContentResult, drafts: ContentDraft[]) {
  await assertTables();
  if (await runHasReviews(result.meta.id)) {
    throw new Error("This run is already stored and has reviewed, scheduled or published drafts. Uploading again would erase them, so nothing was changed.");
  }
  await deleteRun(result.meta.id); // replaces an earlier upload of the same run
  await saveRun(result, drafts);
  console.log(`Uploaded run ${result.meta.id}: ${result.signals.length} signals, ${result.topics.length} topics, ${drafts.length} drafts.`);
}

async function redraft() {
  const { result, drafts } = await readLocal();
  const lines: string[] = [];
  const byId = new Map(drafts.map((d) => [d.id, { ...d, status: d.status === "ok" ? d.status : ("none" as const) }]));
  const todo = [...byId.values()].filter((d) => d.status !== "ok").length;
  console.log(`Drafting ${todo} draft(s) that didn't pass.`);
  await draftAll(result.topics, result.meta.facts, byId, (m) => {
    console.log(m);
    lines.push(logLine(`redraft${m.trim().replace(/^draft/, "")}`));
  }, Date.now() + 40 * 60_000);
  result.meta.log = [...result.meta.log, ...lines];
  await writeLocal(result, [...byId.values()]);
  console.log("Wrote the local files. Store them with --upload.");
}

async function regroup() {
  const { result, drafts } = await readLocal();
  const before = result.topics.filter((t) => t.rank !== null).map((t) => t.key);
  const signals = result.signals.map((s) => readSignal({ source: s.source, text: s.text, url: s.url, keyword: s.keyword, publishedAt: s.publishedAt, metric: s.metric, where: s.where })).filter((s) => s.topicKey);
  const topics = buildTopics(signals, result.meta.weights, new Date(result.meta.startedAt));
  const top = topics.filter((t) => t.rank !== null);
  const keep = drafts.filter((d) => top.some((t) => t.key === d.topicKey));
  for (const t of top) for (const f of DRAFT_FORMATS) if (!keep.some((d) => d.topicKey === t.key && d.format === f)) keep.push(emptyDraft(t.key, f));
  const line = `regroup: ${result.signals.length} → ${signals.length} on-topic signals, ${result.topics.length} → ${topics.length} topics; top 5 ${before.join(", ")} → ${top.map((t) => t.key).join(", ")}`;
  console.log(line);
  result.signals = signals;
  result.topics = topics;
  result.meta.log = [...result.meta.log, logLine(line)];
  await writeLocal(result, keep.map((d) => ({ ...d, id: localDraftId(d.topicKey, d.format) })));
  console.log(`${keep.filter((d) => d.status !== "ok").length} draft(s) to write: run --redraft, then --upload.`);
}

function summary(result: ContentResult, drafts: ContentDraft[]) {
  const ok = drafts.filter((d) => d.status === "ok");
  console.log(`\nGoogle searches ${result.meta.googleSearches}, YouTube searches ${result.meta.youtubeSearches}, signals ${result.meta.signalsSeen} (${result.signals.length} on-topic), topics ${result.topics.length}`);
  console.log(`Drafts: ${ok.length} of ${drafts.length} passed the checks.\n\nTop topics:`);
  for (const t of result.topics.filter((x) => x.rank !== null).sort((a, b) => a.rank! - b.rank!)) {
    const mine = drafts.filter((d) => d.topicKey === t.key);
    console.log(`  #${t.rank} [${t.score} = ${t.base} × ${t.weight}] ${t.label} | ${t.sources.length} sources, ${t.signalCount} signals | drafts: ${mine.map((d) => `${d.format} ${d.status === "ok" ? d.quality : d.status}`).join(", ")}`);
  }
}

async function main() {
  const unknown = process.argv.slice(2).filter((a) => !FLAGS.includes(a));
  if (unknown.length) throw new Error(`Unknown option ${unknown[0]}. Use --upload, --redraft, --regroup or --schedule, or no option for a full run.`);
  if (process.argv.includes("--redraft")) return redraft();
  if (process.argv.includes("--regroup")) return regroup();
  if (process.argv.includes("--upload")) {
    const { result, drafts } = await readLocal();
    return upload(result, drafts);
  }
  const scheduled = process.argv.includes("--schedule");
  let useDb = true;
  try {
    await assertTables();
  } catch (err) {
    if (scheduled) throw err;
    useDb = false;
    console.warn(`\n${err instanceof ContentTablesMissingError ? err.message : `Supabase unavailable: ${err instanceof Error ? err.message : err}`}\nResults stay in the local files; run with --upload after the migration.\n`);
  }
  const { result, drafts } = await runInMemory((m) => console.log(m), scheduled ? "schedule" : "cli");
  await writeLocal(result, drafts);
  console.log(`\nWrote content/content-engine/latest.json (public) and .private/content-latest.json (drafts, admin only, git-ignored).`);
  if (useDb) await upload(result, drafts);
  summary(result, drafts);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

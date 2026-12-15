/**
 * Community Radar pipeline: search (≤15 Serper queries, US, past 6 months,
 * site:reddit.com / site:quora.com) → threads from the results only → score →
 * reply drafts with free models. Nothing is fetched from Reddit or Quora and
 * nothing is posted: drafts are for a person to review and post by hand.
 */
import "server-only";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { callModel, nextClassifier } from "../../analysis/llm-classify";
import { parseModelJson } from "../../analysis/schema";
import { dataSourceName } from "../../config";
import { getServerClient } from "../../supabase/server";
import { loadPitchModels } from "../mention-gaps/run";
import { searchUs } from "../mention-gaps/serper";
import type { AeroFact, GapResult, SearchHit } from "../mention-gaps/types";
import { RunLog } from "../run-log";
import { mentionsAero, REPLY_MAX_TOKENS, replyPrompt, replySchema, verifyReply, withDisclosure } from "./reply";
import { MAX_SEARCHES, QUERIES, RECENCY, applyResolved, isGoogleRedirect, matchDirectUrl, rankThreads, reassess, resolveQuery, searchText, threadsFrom } from "./threads";
import type { CommunityQuery, CommunityRunMeta, Platform, Thread, ThreadDraft } from "./types";

const nowIso = () => new Date().toISOString();

export async function runSearches(queries: CommunityQuery[], log: (m: string) => void = () => {}): Promise<(SearchHit & { platform: Platform })[]> {
  const hits: (SearchHit & { platform: Platform })[] = [];
  for (const q of queries) {
    const found = await searchUs(searchText(q), { tbs: RECENCY.tbs });
    log(`  search "${searchText(q)}" (${RECENCY.label}) → ${found.length} results`);
    hits.push(...found.map((h) => ({ ...h, keyword: q.text, platform: q.platform })));
  }
  return hits;
}

/** AeroLeads facts from the latest Mention Gap run (Supabase, else its committed snapshot). No new fetching. */
export async function loadFacts(log: (m: string) => void = () => {}): Promise<{ facts: AeroFact[]; from: string | null }> {
  if (dataSourceName() === "supabase") {
    const { data, error } = await getServerClient().from("mention_gap_runs").select("id, facts").eq("status", "done").order("finished_at", { ascending: false }).limit(1);
    const row = data?.[0] as { id: string; facts: AeroFact[] } | undefined;
    if (!error && row?.facts?.length) {
      log(`AeroLeads facts: ${row.facts.length}, from Mention Gap run ${row.id} (Supabase)`);
      return { facts: row.facts, from: row.id };
    }
  }
  try {
    const snap = JSON.parse(await readFile(path.join(process.cwd(), "content/mention-gaps/latest.json"), "utf8")) as GapResult;
    log(`AeroLeads facts: ${snap.meta.facts.length}, from Mention Gap run ${snap.meta.id} (snapshot)`);
    return { facts: snap.meta.facts, from: snap.meta.id };
  } catch {
    log("No AeroLeads facts found: drafts will be skipped. Run npm run actions:mention-gaps first.");
    return { facts: [], from: null };
  }
}

export function emptyDraft(url: string): ThreadDraft {
  return { url, reply: null, factIds: [], mentionsAeroLeads: false, model: null, status: "none", note: null };
}

type Classifiers = Awaited<ReturnType<typeof loadPitchModels>>;

/** One draft, one retry if it fails the checks. */
export async function draftReply(thread: Thread, facts: AeroFact[], classifiers: Classifiers, deadline: number): Promise<ThreadDraft | "deferred" | "exhausted"> {
  const base = emptyDraft(thread.url);
  if (facts.length === 0) return { ...base, status: "skipped", note: "No AeroLeads facts available. Run the Mention Gap Finder first." };
  const input = { thread, facts };
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const c = nextClassifier(classifiers);
    if (!c) return "exhausted";
    const prompt = replyPrompt(input) + (attempt ? `\n\nYour previous draft was rejected: ${note}. Fix that and reply with only the JSON object.` : "");
    const res = await callModel(c, prompt, deadline, { runId: null, purpose: "insight", maxOutputTokens: REPLY_MAX_TOKENS });
    if (res.kind === "deferred") return "deferred";
    if (res.kind === "no_budget" || res.kind === "daily") continue;
    if (res.kind === "error") {
      note = res.message.slice(0, 120);
      continue;
    }
    const parsed = parseModelJson(res.text, replySchema);
    if (!parsed.ok) {
      note = parsed.reason;
      continue;
    }
    const reply = { ...parsed.value, reply: withDisclosure(parsed.value.reply) };
    const reason = verifyReply(reply, input);
    if (!reason) {
      const text = reply.reply.trim();
      return { ...base, reply: text, factIds: mentionsAero(text) ? reply.fact_ids : [], mentionsAeroLeads: mentionsAero(text), model: c.model.displayName, status: "ok" };
    }
    note = reason;
  }
  return { ...base, status: "rejected", note: `Draft rejected twice: ${note}.` };
}

export function newMeta(source: CommunityRunMeta["source"]): CommunityRunMeta {
  return {
    id: randomUUID(),
    status: "searching",
    source,
    startedAt: nowIso(),
    finishedAt: null,
    searchProvider: "serper",
    recency: RECENCY.label,
    queries: QUERIES,
    queriesUsed: 0,
    resultsSeen: 0,
    excluded: [],
    facts: [],
    factsFrom: null,
    log: [],
    error: null,
  };
}

/**
 * Replaces Google redirect links with direct reddit.com / quora.com URLs: one exact-title search per
 * thread (no time filter), at most `budget` searches, threads that can be ranked first, best score first.
 * The redirect itself is never followed. Threads left without a direct URL are dropped. Returns re-ranked threads.
 */
export async function resolveRedirects(threads: Thread[], budget: number, now: Date, log: (m: string) => void = () => {}) {
  const todo = threads
    .filter((t) => isGoogleRedirect(t.url))
    .sort((a, b) => Number(b.intent !== "other") - Number(a.intent !== "other") || b.score - a.score || a.bestPosition - b.bestPosition);
  const resolved = new Map<string, string | null>();
  let used = 0;
  for (const t of todo) {
    if (used >= budget) break;
    const q = resolveQuery(t);
    const hits = await searchUs(q);
    used++;
    const direct = matchDirectUrl(t, hits);
    resolved.set(t.url, direct);
    log(`  resolve ${q} → ${direct ?? "no matching direct URL"}`);
  }
  const { threads: kept, dropped } = applyResolved(threads, resolved);
  const ok = [...resolved.values()].filter(Boolean).length;
  log(`Redirect links: ${todo.length} found, ${ok} resolved with ${used} searches, ${dropped.length} dropped`);
  return { threads: rankThreads(kept.map((t) => reassess(t, now))), dropped, resolved, searchesUsed: used };
}

/** Searches and builds the ranked thread list (no model calls). */
export async function searchThreads(meta: CommunityRunMeta, log: (m: string) => void) {
  const hits = await runSearches(meta.queries, log);
  const now = new Date();
  const built = threadsFrom(hits, now);
  log(`${hits.length} results → ${built.threads.length} unique threads, ${built.excluded.length} results excluded`);
  const r = await resolveRedirects(built.threads, MAX_SEARCHES - meta.queries.length, now, log);
  const ranked = r.threads.filter((t) => t.rank !== null).length;
  log(`${r.threads.length} threads with a direct URL, ${ranked} ranked`);
  // Lookups are counted in the log (redirectLookups), so queriesUsed is the topic searches.
  return { threads: r.threads, excluded: [...built.excluded, ...r.dropped], queriesUsed: meta.queries.length, resultsSeen: hits.length };
}

export async function runInMemory(print: (m: string) => void = () => {}) {
  const runLog = new RunLog(print);
  const log = runLog.add;
  const meta = newMeta("cli");
  log(`Searches (${meta.queries.length}, max 15): ${meta.queries.map(searchText).join(" | ")}`);
  const s = await searchThreads(meta, log);
  Object.assign(meta, { queriesUsed: s.queriesUsed, resultsSeen: s.resultsSeen, excluded: s.excluded, status: "drafting" });
  const { facts, from } = await loadFacts(log);
  meta.facts = facts;
  meta.factsFrom = from;

  const drafts = new Map(s.threads.map((t) => [t.url, emptyDraft(t.url)]));
  const top = s.threads.filter((t) => t.rank !== null).sort((a, b) => a.rank! - b.rank!);
  const classifiers = await loadPitchModels();
  const deadline = Date.now() + 30 * 60_000;
  for (const t of top) {
    const out = await draftReply(t, facts, classifiers, deadline);
    const d = out === "deferred" || out === "exhausted" ? { ...emptyDraft(t.url), status: "skipped" as const, note: out === "exhausted" ? "Free model limits used up for today." : "Ran out of time." } : out;
    drafts.set(t.url, d);
    log(`  draft #${t.rank} ${t.community ?? t.platform}: ${d.status}${d.note ? ` (${d.note})` : d.mentionsAeroLeads ? " (mentions AeroLeads)" : " (no AeroLeads mention)"}`);
  }
  meta.status = "done";
  meta.finishedAt = nowIso();
  log("Run finished.");
  meta.log = runLog.stored();
  return { result: { meta, threads: s.threads }, drafts: [...drafts.values()] };
}

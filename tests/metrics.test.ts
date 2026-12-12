import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMentions } from "../lib/analysis/rule-extract";
import { BRAND_DEFS } from "../lib/brands";
import { averagePosition, compareSources, gapList, indexMentions, isLowSample, LOW_SAMPLE_N, ownShareOfVoice, shareOfVoice } from "../lib/metrics";
import { reviewSample, reviewStats } from "../lib/review";
import type { Mention, MentionType, Prompt, Response } from "../lib/types";
import { FIXTURES } from "./fixtures";

const prompt = (id: string): Prompt => ({ id, text: `Question ${id}?`, category: "discovery", active: true, createdAt: "2026-12-12T00:00:00Z" });

function response(id: string, text: string, promptId = "p1", source: Response["source"] = "api"): Response {
  return {
    id, runId: "run", promptId, modelId: source === "api" ? "m-api" : "m-manual", status: "ok", error: null, source, rawText: text, citedUrls: [],
    latencyMs: null, tokensIn: null, tokensOut: null, truncated: false, continuations: 0, analysisStatus: "done", analyzedAt: null, createdAt: "2026-12-12T00:00:00Z",
  };
}

/** Rule extraction on the fixture, with types assigned by hand (as the classifier would). */
function mentionsFor(r: Response, types: Partial<Record<string, MentionType>> = {}): Mention[] {
  return extractMentions(r.rawText, BRAND_DEFS).map((m) => ({
    id: `${r.id}-${m.brand}`, responseId: r.id, brand: m.brand, position: m.position, sentiment: "neutral",
    mentionType: types[m.brand] ?? "recommended", evidence: m.evidence, charIndex: m.charIndex, method: "rule", verified: true,
  }));
}

const responses = [
  response("r1", FIXTURES.aliases),
  response("r2", FIXTURES.gap),
  response("r3", FIXTURES.warned),
  response("r4", FIXTURES.none),
  response("r5", FIXTURES.gap, "p1", "manual"),
];
const mentions = [
  ...mentionsFor(responses[0]),
  ...mentionsFor(responses[1]),
  ...mentionsFor(responses[2], { ZoomInfo: "warned_against" }),
  ...mentionsFor(responses[4], { Kaspr: "mentioned" }),
];
const byResponse = indexMentions(mentions);

describe("metrics", () => {
  it("share of voice counts recommended mentions only, with n", () => {
    const api = mentions.filter((m) => m.responseId !== "r5");
    // r1: 5 recommended, r2: 3, r3: Apollo only (ZoomInfo is warned against) = 9.
    const sov = shareOfVoice(api);
    assert.equal(sov[0].n, 9);
    assert.equal(sov.find((r) => r.brand === "ZoomInfo")!.recommended, 1);
    assert.deepEqual(ownShareOfVoice(api), { value: 1 / 9, n: 9 });
    assert.deepEqual(ownShareOfVoice([]), { value: null, n: 0 });
  });

  it("average position uses recommendations only and reports n", () => {
    assert.deepEqual(averagePosition(mentions), { value: 4, n: 1 });
    assert.deepEqual(averagePosition(mentions, "ZoomInfo"), { value: 3, n: 2 });
  });

  it("flags samples under 5 as low", () => {
    assert.equal(LOW_SAMPLE_N, 5);
    assert.equal(isLowSample(4), true);
    assert.equal(isLowSample(5), false);
    assert.equal(isLowSample(averagePosition(mentions).n), true);
  });

  it("lists gaps where ≥2 competitors are recommended and AeroLeads isn't", () => {
    const gaps = gapList([prompt("p1")], responses, byResponse);
    assert.equal(gaps.length, 1);
    // r2 (Lusha, Kaspr, ZoomInfo) and r5 (Lusha, ZoomInfo recommended); r3 has only Apollo recommended.
    assert.deepEqual(gaps[0].gapResponses.map((r) => r.id), ["r2", "r5"]);
    assert.equal(gaps[0].totalResponses, 5);
    assert.deepEqual(gaps[0].competitors[0], { brand: "Lusha", count: 2 });
  });

  it("compares API and manual answers on shared prompts without mixing them", () => {
    const c = compareSources(responses, byResponse);
    assert.equal(c.sharedPrompts, 1);
    assert.deepEqual(c.rows.map((r) => [r.source, r.answers]), [["api", 4], ["manual", 1]]);
    assert.equal(c.rows[1].ownRecommendRate, 0);
  });

  it("review stats: precision, recall and classification accuracy with counts", () => {
    const sample = reviewSample("run", responses, 3);
    assert.deepEqual(reviewSample("run", responses, 3), sample, "the sample is fixed per run");
    const all = reviewStats(responses, mentions, [
      { id: "a", responseId: "r1", mentionId: "r1-Apollo", brand: "Apollo", verdict: "correct", note: null, createdAt: "" },
      { id: "b", responseId: "r1", mentionId: "r1-Hunter", brand: "Hunter", verdict: "wrong_type", note: null, createdAt: "" },
      { id: "c", responseId: "r2", mentionId: "r2-Kaspr", brand: "Kaspr", verdict: "wrong", note: null, createdAt: "" },
      { id: "d", responseId: "r4", mentionId: null, brand: "Hunter", verdict: "missed", note: null, createdAt: "" },
    ]);
    assert.deepEqual([all.precision.hits, all.precision.n], [2, 3]);
    assert.deepEqual([all.recall.hits, all.recall.n], [2, 3]);
    assert.deepEqual([all.classification.hits, all.classification.n], [1, 2]);
  });
});

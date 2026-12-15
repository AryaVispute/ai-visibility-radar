import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DISCLOSURE } from "../lib/actions/community/reply";
import { contentUtmLink, draftSchema, normalizeFields, qualityScore, verifyDraft, type DraftInput } from "../lib/actions/content/drafts";
import { collectSignals, communitySignals, googleSignals } from "../lib/actions/content/signals";
import { buildTopics, kindOf, nearestTool, rankTopics, recencyPoints, scoreParts, topicLabel, topicOf } from "../lib/actions/content/topics";
import type { Signal, Topic } from "../lib/actions/content/types";
import { learnWeights, MAX_WEIGHT, resultRows } from "../lib/actions/content/weights";

const NOW = new Date("2026-12-15T12:00:00Z");
const sig = (text: string, over: Partial<Signal> = {}): Signal => {
  const t = topicOf(text);
  return { source: "google_paa", text, url: null, keyword: null, publishedAt: null, metric: null, where: null, competitors: [], aeroleads: /aeroleads/i.test(text), topicKey: t?.key ?? null, ...over };
};

describe("content topics", () => {
  it("groups questions by kind and tool", () => {
    assert.equal(topicOf("What are some effective alternatives to Apollo?")?.key, "alternative:Apollo");
    assert.equal(topicOf("Which is better, Apollo or Lusha?")?.key, "comparison:Apollo|Lusha");
    assert.equal(topicOf("Is Lusha better than ZoomInfo?")?.key, "comparison:Lusha|ZoomInfo");
    assert.equal(topicOf("What is the best email finder app?")?.key, "best:email");
    assert.equal(topicOf("How do you find phone numbers from LinkedIn leads?")?.key, "how_to:phone");
    assert.equal(topicOf("Is there a free email finder?")?.key, "free:email");
  });
  it("drops what isn't about getting contact data", () => {
    assert.equal(topicOf("Is there anything better than Apollo TV?"), null);
    assert.equal(topicOf("Should employers expect staff to check work emails after hours?"), null);
    assert.equal(topicOf("Here are all the phones I have and their value!"), null);
    assert.equal(topicOf("ZoomInfo"), null);
    assert.equal(topicOf("Best apollo alternatives"), null);
    assert.equal(topicOf("Best apollo alternatives", "Apollo alternatives")?.key, "alternative:Apollo");
  });
  it("files an alternatives question under the tool next to the word", () => {
    assert.equal(nearestTool("Hunter Alternative Test on 500 Contacts (Enrow, Dropcontact, Apollo, Kaspr)", ["Apollo", "Hunter", "Kaspr"], "alternative"), "Hunter");
    assert.equal(kindOf("Apollo or Lusha for phone numbers?", ["Apollo", "Lusha"]), "comparison");
  });
  it("labels topics in plain words", () => {
    assert.equal(topicLabel("comparison", "Apollo|ZoomInfo"), "Apollo vs ZoomInfo");
    assert.equal(topicLabel("alternative", "Apollo"), "Apollo alternatives");
    assert.equal(topicLabel("how_to", "email"), "How to find someone's work email");
  });
  it("scores sources, volume, recency, competitors and AeroLeads missing", () => {
    const list = [
      sig("Which is better, Apollo or Lusha?", { competitors: ["Apollo", "Lusha"] }),
      sig("Lusha vs Apollo for email?", { source: "community", publishedAt: "2026-12-01", competitors: ["Apollo", "Lusha"] }),
    ];
    const p = scoreParts(list, NOW);
    assert.deepEqual(p, { sources: 12, volume: 3, recency: 20, competitors: 10, aeroleadsMissing: 15 });
    assert.equal(recencyPoints(null, ["google_paa"], NOW), 14);
    assert.equal(recencyPoints("2026-03-01", ["youtube"], NOW), 4);
    assert.equal(scoreParts([...list, sig("Apollo vs AeroLeads?", { aeroleads: true })], NOW).aeroleadsMissing, 0);
  });
  it("needs 2 signals per topic, applies the learned weight, and never drafts general topics", () => {
    const signals = [
      sig("What are some effective alternatives to Apollo?"),
      sig("Is there free alternative to Apollo?", { source: "community" }),
      sig("What is the best email finder app?"),
    ];
    const w = learnWeights([]);
    w.kinds = w.kinds.map((k) => (k.key === "alternative" ? { ...k, weight: 1.5 } : k));
    const topics = buildTopics(signals, w, NOW);
    assert.equal(topics.length, 1);
    assert.equal(topics[0].score, Math.round(topics[0].base * 1.5));
    const general = { ...topics[0], key: "general:email", kind: "general" as const, score: 999 };
    assert.deepEqual(rankTopics([general, topics[0]]).map((t) => t.rank), [null, 1]);
  });
  it("collects signals without repeats and keeps only on-topic ones", () => {
    const raw = [
      ...googleSignals("Apollo alternatives", { peopleAlsoAsk: [{ question: "Is there another app like Apollo?", link: null }], relatedSearches: ["Apollo IO", "Best apollo alternatives", "Best apollo alternatives"] }),
      ...communitySignals([{ url: "u", platform: "reddit", community: "r/sales", title: "Off topic chat", snippet: "", postedAt: null, dateText: "", comments: null, queries: [], bestPosition: 1, competitors: [], aeroleadsNamed: false, intent: "other", score: 0, rank: null }]),
    ];
    const { signals, seen } = collectSignals(raw);
    assert.equal(seen, 3);
    assert.deepEqual(signals.map((s) => s.text), ["Is there another app like Apollo?", "Best apollo alternatives"]);
  });
});

describe("content drafts", () => {
  const topic: Pick<Topic, "key" | "kind" | "label" | "competitors" | "examples"> = {
    key: "comparison:Apollo|Lusha",
    kind: "comparison",
    label: "Apollo vs Lusha",
    competitors: ["Apollo", "Lusha"],
    examples: ["Which is better, Apollo or Lusha?", "Apollo vs Lusha for finding phone numbers: which is better for SMB sales?"],
  };
  const facts = [
    { id: "F2", text: "Verified emails and phone numbers for 650M+ professionals.", sourceUrl: "https://aeroleads.com/" },
    { id: "F14", text: "10 credits to try it out", sourceUrl: "https://aeroleads.com/pricing" },
    { id: "F20", text: "Starting price: $49 a month, no per-user pricing", sourceUrl: "https://aeroleads.com/compare/aeroleads-vs-apollo" },
  ];
  const input: DraftInput = { topic, facts };
  const link = contentUtmLink("reddit", topic.key);
  const reply = (body: string) => normalizeFields("reddit", { reply: body });
  const good =
    "Apollo or Lusha? It depends on what you need most. Apollo is a broad all-in-one platform, while Lusha leans on a browser extension for quick lookups of phone numbers. Test each on a small sample of contacts you already know before you pay. " +
    `AeroLeads is another option, with verified emails and phone numbers for 650M+ professionals and 10 credits to try it out: ${link}`;

  it("builds the UTM link per channel and topic", () => {
    assert.equal(link, "https://aeroleads.com/?utm_source=reddit&utm_medium=content&utm_campaign=content-engine&utm_content=comparison-apollo-lusha");
  });
  it("adds the disclosure line to Reddit answers and accepts a supported draft", () => {
    const f = reply(good);
    assert.ok(f.reply.endsWith(DISCLOSURE));
    assert.equal(verifyDraft("reddit", f, ["F2", "F14"], input, NOW), null);
  });
  it("rejects unsupported claims, stray numbers, prices, extra links and unknown facts", () => {
    assert.match(verifyDraft("reddit", reply(good.replace("AeroLeads is another option", "AeroLeads is the most accurate option")), ["F2", "F14"], input, NOW)!, /unsupported claim/);
    assert.match(verifyDraft("reddit", reply(good.replace("10 credits", "50 credits")), ["F2", "F14"], input, NOW)!, /number 50/);
    assert.match(verifyDraft("reddit", reply(`${good} Lusha costs $99.`), ["F2", "F14"], input, NOW)!, /number 99|price/);
    assert.match(verifyDraft("reddit", reply(`${good} See also https://example.org`), ["F2", "F14"], input, NOW)!, /link other/);
    assert.match(verifyDraft("reddit", reply(good), ["F99"], input, NOW)!, /unknown fact/);
    assert.match(verifyDraft("reddit", reply(good.replace(link, "")), ["F2", "F14"], input, NOW)!, /missing the tracking link/);
    assert.equal(verifyDraft("reddit", reply(good.replace("Apollo is a broad", "Snov.io and Apollo are broad")), ["F2", "F14"], input, NOW), null);
  });
  it("checks format rules: thumbnail length and outline sections", () => {
    const yt = {
      title: "Apollo vs Lusha: which finds phone numbers?",
      thumbnail: "Apollo or Lusha for phone numbers in sales",
      script: `${good.replace(link, "")} `.repeat(2).slice(0, 900),
      description: `Apollo vs Lusha compared for phone numbers. Try AeroLeads: ${contentUtmLink("youtube", topic.key)}`,
    };
    assert.match(verifyDraft("youtube", yt, ["F2", "F14"], input, NOW)!, /thumbnail/);
    const schema = draftSchema("blog");
    assert.equal(schema.safeParse({ title: "x", outline: "y", cta: "z", fact_ids: [] }).success, false);
  });
  it("scores quality in four parts", () => {
    const q = qualityScore("reddit", reply(good), ["F2", "F14"], input);
    assert.deepEqual(Object.keys(q.parts), ["hook", "specificity", "facts", "cta"]);
    assert.equal(q.parts.facts, 20);
    assert.equal(q.parts.cta, 25); // "try it out" next to the link
    assert.ok(q.score > 50 && q.score <= 100);
    assert.equal(qualityScore("reddit", reply(good), ["F2", "F14", "F20"], input).parts.facts, 25);
  });
});

describe("content learning loop", () => {
  const pub = (kind: "alternative" | "best", format: "linkedin" | "reddit", views: number, clicks: number, signups = 0) =>
    ({ kind, format, review: "published" as const, views, clicks, signups });
  it("is neutral with no results", () => {
    const w = learnWeights([]);
    assert.ok([...w.kinds, ...w.formats].every((x) => x.weight === 1 && x.n === 0));
  });
  it("only counts published drafts with views", () => {
    assert.equal(resultRows([pub("best", "reddit", 0, 0), { ...pub("best", "reddit", 100, 5), review: "approved" as const }, pub("best", "reddit", 100, 5)]).length, 1);
  });
  it("raises better formats and kinds, shrunk toward 1 and capped", () => {
    const rows = resultRows([pub("alternative", "reddit", 100, 20, 2), pub("best", "linkedin", 1000, 10)]);
    const w = learnWeights(rows);
    const reddit = w.formats.find((x) => x.key === "reddit")!;
    const linkedin = w.formats.find((x) => x.key === "linkedin")!;
    assert.ok(reddit.weight > 1 && reddit.weight <= MAX_WEIGHT);
    assert.ok(linkedin.weight < 1);
    assert.match(reddit.reason, /shrunk toward 1/);
    assert.equal(w.kinds.find((x) => x.key === "free")!.weight, 1);
    assert.equal(w.results, 2);
  });
});

describe("content admin input", async () => {
  const { editInputSchema, publishInputSchema, resultsInputSchema, reviewInputSchema, scheduleInputSchema } = await import("../lib/actions/content/validation");
  const id = "4f9c1d2e-8a7b-4c3d-9e1f-0a1b2c3d4e5f";
  it("accepts valid changes", () => {
    assert.ok(reviewInputSchema.safeParse({ id, review: "approved" }).success);
    assert.ok(scheduleInputSchema.safeParse({ id, date: "2026-12-20" }).success);
    assert.ok(scheduleInputSchema.safeParse({ id, date: null }).success);
    assert.ok(publishInputSchema.safeParse({ id, url: "https://www.linkedin.com/posts/x", date: "2026-12-15" }).success);
    assert.deepEqual(resultsInputSchema.parse({ id, views: "120", clicks: "7", signups: 1 }), { id, views: 120, clicks: 7, signups: 1 });
    assert.ok(editInputSchema.safeParse({ id, fields: { post: "text" }, factIds: ["F2"] }).success);
  });
  it("rejects local ids, bad dates, non-http links, negative or fractional results, and odd fields", () => {
    assert.equal(reviewInputSchema.safeParse({ id: "comparison:Apollo|Lusha|reddit", review: "approved" }).success, false);
    assert.equal(reviewInputSchema.safeParse({ id, review: "published" }).success, false);
    assert.equal(scheduleInputSchema.safeParse({ id, date: "next friday" }).success, false);
    assert.equal(publishInputSchema.safeParse({ id, url: "javascript:alert(1)", date: "2026-12-15" }).success, false);
    assert.equal(resultsInputSchema.safeParse({ id, views: -1, clicks: 0, signups: 0 }).success, false);
    assert.equal(resultsInputSchema.safeParse({ id, views: 1.5, clicks: 0, signups: 0 }).success, false);
    assert.equal(editInputSchema.safeParse({ id, fields: { "<script>": "x" }, factIds: [] }).success, false);
    assert.equal(editInputSchema.safeParse({ id, fields: { post: "x" }, factIds: ["2"] }).success, false);
  });
});

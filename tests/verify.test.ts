import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMentions } from "../lib/analysis/rule-extract";
import { parseClassification } from "../lib/analysis/schema";
import { appearsLiterally, verifyClassification } from "../lib/analysis/verify";
import { BRAND_DEFS } from "../lib/brands";
import { FIXTURES } from "./fixtures";

describe("verification", () => {
  it("drops a brand the rules didn't find, and invented other brands", () => {
    const rule = extractMentions(FIXTURES.warned, BRAND_DEFS).map((m) => m.brand);
    assert.deepEqual(rule, ["ZoomInfo", "Apollo"]);
    const llm = parseClassification(
      JSON.stringify({
        brands: [
          { name: "ZoomInfo", type: "warned_against", sentiment: "negative" },
          { name: "apollo.io", type: "recommended", sentiment: "positive" },
          { name: "AeroLeads", type: "recommended", sentiment: "positive" },
        ],
        other_brands: ["SalesQL", "Prospeo", "Clearbit", "Hunter"],
      }),
    );
    const v = verifyClassification(rule, llm, FIXTURES.warned);
    assert.deepEqual(
      v.mentions.map((m) => [m.brand, m.mentionType, m.verified]),
      [
        ["ZoomInfo", "warned_against", true],
        ["Apollo", "recommended", true],
      ],
    );
    assert.deepEqual(v.otherBrands, ["SalesQL", "Prospeo"]);
    assert.deepEqual(
      v.rejected.map((r) => [r.reason, r.value]),
      [
        ["invented_brand", "AeroLeads"],
        ["other_not_in_text", "Clearbit"],
        ["other_is_tracked", "Hunter"],
      ],
    );
  });

  it("keeps rule-found brands with a default type when the model skips them", () => {
    const rule = extractMentions(FIXTURES.gap, BRAND_DEFS).map((m) => m.brand);
    const v = verifyClassification(rule, { brands: [{ name: "Lusha", type: "recommended", sentiment: "positive" }], other_brands: [] }, FIXTURES.gap);
    assert.deepEqual(
      v.mentions.map((m) => [m.brand, m.mentionType, m.verified]),
      [
        ["Lusha", "recommended", true],
        ["Kaspr", "mentioned", false],
        ["ZoomInfo", "mentioned", false],
      ],
    );
  });

  it("rejects malformed classifier output", () => {
    assert.throws(() => parseClassification('{"brands":[{"name":"Apollo","type":"best"}]}'));
    assert.throws(() => parseClassification("I think Apollo is recommended."));
    assert.equal(parseClassification('```json\n{"brands":[],"other_brands":[]}\n```').brands.length, 0);
  });

  it("matches other brands literally, as whole words", () => {
    assert.equal(appearsLiterally(FIXTURES.warned, "salesql"), true);
    assert.equal(appearsLiterally(FIXTURES.warned, "Sales"), false);
  });
});

import { joinContinuation } from "../lib/providers/continue";

describe("answer continuations", () => {
  it("joins mid-word cuts as-is and adds a space after a finished sentence", () => {
    assert.equal(joinContinuation("Apollo is recomm", "ended for startups."), "Apollo is recommended for startups.");
    assert.equal(joinContinuation("1. Apollo.", "Hunter is next."), "1. Apollo. Hunter is next.");
    assert.equal(joinContinuation("Tools:\n", "- Lusha"), "Tools:\n- Lusha");
  });
});

import { parseBuildLog } from "../lib/build-log";

describe("build log", () => {
  it("splits PROMPTS.md entries into prompt and summary", () => {
    const md = "# Prompt log\n\n## 1\n\n```text\nBuild the radar.\nPlan first.\n```\n\n**Summary.** Planned it.\n\n---\n\n## 2\n\n**Prompt (verbatim):**\n\n```\nAdd tests\n```\n\n**Summary:**\n- Added tests.\n";
    const entries = parseBuildLog(md);
    assert.deepEqual(entries.map((e) => [e.number, e.title, e.summary]), [
      [1, "Build the radar.", "Planned it."],
      [2, "Add tests", "- Added tests."],
    ]);
  });
});

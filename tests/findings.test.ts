import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkFindings, findingsSections } from "../lib/findings/placeholders";

describe("findings check", () => {
  it("accepts known placeholders and list markers", () => {
    assert.deepEqual(checkFindings("---\nstatus: draft\n---\n## Findings\n\n1. AeroLeads has {{sov.AeroLeads}} share of voice across {{n.responses}} answers."), []);
  });
  it("rejects unknown placeholders and raw numbers", () => {
    const problems = checkFindings("AeroLeads has 12% share.\nSee {{sov.Nope}}.\nWe asked 3 models.");
    assert.deepEqual(problems.map((p) => [p.line, p.message.split(" ")[0]]), [
      [1, "raw"],
      [2, "unknown"],
      [3, "raw"],
    ]);
  });
  it("reads sections and the draft flag", () => {
    const { draft, sections } = findingsSections("---\nstatus: draft\n---\n# Title\n\n## Executive summary\n\nShort.\n\n## Findings\n\n- One");
    assert.equal(draft, true);
    assert.equal(sections.get("executive summary"), "Short.");
  });
});

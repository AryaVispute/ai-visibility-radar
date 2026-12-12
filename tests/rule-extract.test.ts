import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractMentions, sentenceAt } from "../lib/analysis/rule-extract";
import { BRAND_DEFS } from "../lib/brands";
import { FIXTURES } from "./fixtures";

const brandsIn = (text: string) => extractMentions(text, BRAND_DEFS).map((m) => m.brand);

describe("rule extraction", () => {
  it("matches aliases case-insensitively and orders by first occurrence", () => {
    const found = extractMentions(FIXTURES.aliases, BRAND_DEFS);
    assert.deepEqual(
      found.map((m) => [m.brand, m.position]),
      [
        ["Apollo", 1],
        ["Hunter", 2],
        ["Snov.io", 3],
        ["AeroLeads", 4],
        ["RocketReach", 5],
      ],
    );
    const aero = found.find((m) => m.brand === "AeroLeads")!;
    assert.equal(FIXTURES.aliases.slice(aero.charIndex, aero.charIndex + 9), "AeroLeads");
    assert.equal(aero.evidence, "AeroLeads finds emails and phone numbers from LinkedIn.");
  });

  it("respects word boundaries", () => {
    assert.deepEqual(brandsIn(FIXTURES.boundaries), ["Lusha", "ZoomInfo"]);
  });

  it("ignores a brand inside its own domain link but counts third-party URLs", () => {
    assert.deepEqual(brandsIn(FIXTURES.urls), ["Kaspr", "Lusha"]);
  });

  it("returns nothing when no tracked brand is named", () => {
    assert.deepEqual(brandsIn(FIXTURES.none), []);
  });

  it("keeps the evidence sentence intact around dotted names", () => {
    const text = "We tried many tools. Snov.io worked best for us. Others were slow.";
    assert.equal(sentenceAt(text, text.indexOf("Snov.io")), "Snov.io worked best for us.");
  });
});

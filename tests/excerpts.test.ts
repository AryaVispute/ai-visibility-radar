import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cleanEvidence, pickExcerpts } from "../lib/actions/excerpts";
import type { RunDetail } from "../lib/data/types";

type Mention = RunDetail["responses"][number]["mentions"][number];

function mention(brand: string, evidence: string | null, mentionType = "recommended", position = 1): Mention {
  return { id: `${brand}-${position}`, responseId: "r", brand, position, sentiment: "positive", mentionType, evidence, charIndex: 0, method: "rule" } as unknown as Mention;
}

function detail(responses: { model: string; mentions: Mention[] }[]): RunDetail {
  return {
    models: [...new Set(responses.map((r) => r.model))].map((id) => ({ id, displayName: `Model ${id}` })),
    responses: responses.map((r, i) => ({ id: `r${i}`, modelId: r.model, mentions: r.mentions })),
  } as unknown as RunDetail;
}

describe("answer excerpts", () => {
  it("cleans markdown, list markers and table pipes without rewording", () => {
    assert.equal(cleanEvidence("1. **Apollo.io** - Best all-around free option"), "Apollo.io - Best all-around free option");
    assert.equal(cleanEvidence("| Lusha | Easiest UI | Lowest friction |"), "Lusha: Easiest UI; Lowest friction");
    assert.equal(cleanEvidence("See [Hunter](https://hunter.io) for domains"), "See Hunter for domains");
  });

  it("keeps recommended competitors only, 6 to 20 words, with the brand underlined", () => {
    const d = detail([
      {
        model: "a",
        mentions: [
          mention("Apollo", "Apollo.io: A massive database with a fantastic free tier and very affordable paid plans."),
          mention("AeroLeads", "AeroLeads is a solid option for finding business emails quickly.", "recommended", 2),
          mention("Lusha", "Lusha", "recommended", 3),
          mention("Hunter", "Hunter.io is mentioned here only in passing for teams that need it.", "mentioned", 4),
          mention("Kaspr", "Kaspr ".repeat(25), "recommended", 5),
        ],
      },
    ]);
    const out = pickExcerpts(d);
    assert.equal(out.length, 1);
    assert.equal(out[0].brand, "Apollo");
    assert.equal(out[0].text.slice(out[0].start, out[0].end), "Apollo");
    assert.equal(out[0].model, "Model a");
  });

  it("takes turns between models, drops duplicates and respects the cap", () => {
    const line = (b: string) => `${b} is a strong choice for finding verified work emails fast.`;
    const d = detail([
      { model: "a", mentions: [mention("Apollo", line("Apollo"), "recommended", 1), mention("Lusha", line("Lusha"), "recommended", 2), mention("Hunter", line("Hunter"), "recommended", 3)] },
      { model: "b", mentions: [mention("Apollo", line("Apollo"), "recommended", 1), mention("Kaspr", line("Kaspr"), "recommended", 2)] },
    ]);
    const out = pickExcerpts(d, 3);
    assert.deepEqual(out.map((e) => `${e.model}:${e.brand}`), ["Model a:Apollo", "Model b:Kaspr", "Model a:Lusha"]);
    assert.deepEqual(pickExcerpts(null), []);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aboutBrand, cleanEvidence, endCleanly, isHeading, pickExcerpts, startsCleanly } from "../lib/actions/excerpts";
import type { RunDetail } from "../lib/data/types";

type Mention = RunDetail["responses"][number]["mentions"][number];

function mention(brand: string, evidence: string | null, mentionType = "recommended", position = 1): Mention {
  return { id: `${brand}-${position}`, responseId: "r", brand, position, sentiment: "positive", mentionType, evidence, charIndex: 0, method: "rule" } as unknown as Mention;
}

function detail(responses: { model: string; mentions: Mention[]; prompt?: string; rawText?: string }[]): RunDetail {
  return {
    models: [...new Set(responses.map((r) => r.model))].map((id) => ({ id, displayName: `Model ${id}` })),
    prompts: responses.map((r, i) => ({ id: `p${i}`, text: r.prompt ?? "Which email finder should I use?" })),
    responses: responses.map((r, i) => ({ id: `r${i}`, modelId: r.model, promptId: `p${i}`, rawText: r.rawText ?? "", mentions: r.mentions })),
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

  it("starts at a word boundary and ends cleanly", () => {
    assert.equal(startsCleanly("f you want to find someone's work email, use Apollo.io."), false);
    assert.equal(startsCleanly("If you want to find someone's work email, use Apollo.io."), true);
    assert.equal(startsCleanly("“Apollo.io is great.”"), true);
    assert.equal(endCleanly("Lusha: easy to use for phone numbers,"), "Lusha: easy to use for phone numbers");
    assert.equal(endCleanly("Apollo is good for teams and"), null);
    assert.equal(endCleanly("Apollo is good for teams…"), null);
  });

  it("keeps words apart when stripping markdown", () => {
    assert.equal(cleanEvidence("Data accuracy and**pricing** for Lusha"), "Data accuracy and pricing for Lusha");
    assert.equal(cleanEvidence("Lusha<br>is easy to use"), "Lusha is easy to use");
  });

  it("skips headings, lines naming AeroLeads, and answers to prompts that name AeroLeads", () => {
    assert.equal(isHeading("* RocketReach vs Lusha: Data accuracy and pricing", "RocketReach vs Lusha: Data accuracy and pricing"), true);
    assert.equal(isHeading("### Apollo.io for startups", "Apollo.io for startups"), true);
    assert.equal(isHeading("**Lusha**", "Lusha"), true);
    assert.equal(isHeading("- Lusha: one of the most popular tools for phone numbers.", "Lusha: one of the most popular tools for phone numbers."), false);
    const good = "Lusha: one of the most popular tools for finding direct phone numbers.";
    const d = detail([
      { model: "a", prompt: "Compare RocketReach, Lusha and AeroLeads on pricing.", mentions: [mention("Lusha", good)] },
      { model: "b", mentions: [mention("Kaspr", "Kaspr is a good pick, and AeroLeads is cheaper for bulk lookups.")] },
      { model: "c", rawText: "* RocketReach vs Lusha: Data accuracy and pricing", mentions: [{ ...mention("RocketReach", "RocketReach vs Lusha: Data accuracy and pricing"), charIndex: 3 } as Mention] },
      { model: "d", mentions: [mention("Apollo", "f you want to find someone's professional work email, my top pick is Apollo.io.")] },
      { model: "e", mentions: [mention("Lusha", good)] },
    ]);
    assert.deepEqual(pickExcerpts(d).map((e) => e.model), ["Model e"]);
  });

  it("keeps lines about the recommended brand, not downsides that compare to it", () => {
    const t1 = "Downside: Can be on the pricier side, and their email database isn't always as robust as ZoomInfo's.";
    assert.equal(aboutBrand(t1, t1.indexOf("ZoomInfo"), t1.indexOf("ZoomInfo") + 8), false);
    const t2 = "Best Overall Freemium Value: Apollo.io";
    assert.equal(aboutBrand(t2, t2.indexOf("Apollo"), t2.indexOf("Apollo") + 6), true);
    const t3 = "Lusha: One of the most popular tools for finding direct phone numbers and emails.";
    assert.equal(aboutBrand(t3, 0, 5), true);
  });
});

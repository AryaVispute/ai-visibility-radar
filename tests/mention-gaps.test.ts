import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractAeroFacts } from "../lib/actions/mention-gaps/facts";
import { buildKeywords, MAX_QUERIES } from "../lib/actions/mention-gaps/keywords";
import { articleTitle, brandsOnPage, contactKind, excludeReason, isVendorBlog, pageType, readArticle, scoreOpportunity } from "../lib/actions/mention-gaps/page";
import { stripTags } from "../lib/actions/index-audit/html";
import { utmLink, verifyPitch } from "../lib/actions/mention-gaps/pitch";
import { buildGapReport, gapsCsv } from "../lib/actions/mention-gaps/report";
import type { GapPage } from "../lib/actions/mention-gaps/types";

describe("keywords", () => {
  it("adds gap questions after the fixed list, de-duplicated and capped", () => {
    const k = buildKeywords(["Best email finder tools", "Which tool finds phone numbers?", ...Array.from({ length: 30 }, (_, i) => `q${i}`)]);
    assert.ok(k.length <= MAX_QUERIES);
    assert.equal(k.filter((x) => x.text.toLowerCase() === "best email finder tools").length, 1);
    assert.equal(k.find((x) => x.text === "Which tool finds phone numbers?")?.source, "gap");
  });
});

describe("candidates", () => {
  it("excludes vendors and communities", () => {
    assert.match(excludeReason("https://hunter.io/email-finder")!, /Hunter/);
    assert.match(excludeReason("https://www.reddit.com/r/sales/x")!, /community/);
    assert.match(excludeReason("https://aeroleads.com/blog")!, /AeroLeads/);
    assert.equal(excludeReason("https://example.com/best-email-finders"), null);
  });
  it("classifies page types", () => {
    assert.equal(pageType("https://x.com/blog/apollo-alternatives", "12 Apollo Alternatives"), "listicle");
    assert.equal(pageType("https://x.com/apollo-vs-lusha", "Apollo vs Lusha"), "comparison");
    assert.equal(pageType("https://www.g2.com/products/lusha/competitors", "Lusha competitors"), "directory");
    assert.equal(pageType("https://x.com/lusha-review", "Lusha Review"), "review");
    assert.equal(pageType("https://x.com/about", "About us"), "other");
  });
});

describe("brands on a page", () => {
  it("needs exact casing or a link for common words", () => {
    assert.deepEqual(brandsOnPage("Every job hunter knows apollo missions.", []), []);
    assert.deepEqual(brandsOnPage("Try Hunter and Apollo.", []), ["Apollo", "Hunter"]);
    assert.deepEqual(brandsOnPage("Great tools", ["lusha.com"]), ["Lusha"]);
    assert.deepEqual(brandsOnPage("we like aeroleads", []), ["AeroLeads"]);
  });
  it("reads author and contact links only when published", () => {
    const html = `<html><head><title>10 Best Apollo Alternatives</title><meta name="author" content="Jane Doe"></head><body><main><h1>Best</h1><p>Lusha, ZoomInfo and RocketReach are covered here.</p></main>
      <footer><a href="/contact-us">Contact</a><a href="/write-for-us">Write for us</a><a href="mailto:hi@x.com">Email</a></footer></body></html>`;
    const a = readArticle(html, "https://blog.example.com/apollo-alternatives");
    assert.equal(a.author, "Jane Doe");
    assert.equal(a.contactUrl, "https://blog.example.com/contact-us");
    assert.equal(a.writeForUsUrl, "https://blog.example.com/write-for-us");
    assert.deepEqual(a.competitors, ["Lusha", "RocketReach", "ZoomInfo"]);
    assert.equal(a.aeroleadsPresent, false);
    const bare = readArticle("<html><head><title>T</title></head><body><p>Apollo</p></body></html>", "https://x.com/a");
    assert.equal(bare.author, null);
    assert.equal(bare.contactUrl, null);
  });
});

describe("contact links", () => {
  it("accepts contact and write-for-us paths only", () => {
    const page = "https://x.com/blog/best-tools";
    assert.equal(contactKind("https://x.com/contact-us", "Contact", page), "contact");
    assert.equal(contactKind("https://x.com/write-for-us", "Write for us", page), "write_for_us");
    assert.equal(contactKind("https://x.com/contact_us/", "", page), "contact");
    assert.equal(contactKind("https://x.com/en/publish-as-guest", "", page), "write_for_us");
    assert.equal(contactKind("https://x.com/service/contact-center/", "", page), null);
    assert.equal(contactKind("https://x.com/products/advertising/", "Advertise", page), null);
    assert.equal(contactKind("https://x.com/blog/supercharge-your-linkedin-lead-generation", "find contact info fast", page), null);
    assert.equal(contactKind("https://x.com/blog/best-tools/", "Contact", page), null);
    assert.equal(contactKind("https://x.com/", "Contact", page), null);
  });
});

describe("vendor blogs and titles", () => {
  it("tags a site that lists its own product", () => {
    const html = `<html><head><meta property="og:site_name" content="Pin"></head><body><h2>1. Pin</h2></body></html>`;
    assert.equal(isVendorBlog("Pin finds emails. Pin is great. Pin wins.", html, "https://www.pin.com/blog/x"), true);
    assert.equal(isVendorBlog("Apollo and Lusha are covered.", "<html></html>", "https://www.justalternativeto.com/rocketreach"), false);
  });
  it("prefers the H1 and drops a site suffix", () => {
    assert.equal(articleTitle("13 Best RocketReach Alternatives in 2026", "13 Best RocketReach Alternatives in 2026 | Just Alternative To"), "13 Best RocketReach Alternatives in 2026");
    assert.equal(articleTitle(null, "Top 12 Hunter.io Alternatives | RB2B"), "Top 12 Hunter.io Alternatives");
  });
  it("strips tags whose attributes contain >", () => {
    assert.equal(stripTags(`<li data-action="click->analytics#track">Free credits</li>`).trim(), "Free credits");
  });
});

describe("scoring", () => {
  it("scores only pages missing AeroLeads that list competitors", () => {
    assert.equal(scoreOpportunity({ competitors: ["Apollo"], aeroleadsPresent: true, bestPosition: 1, pageType: "listicle" }), null);
    assert.equal(scoreOpportunity({ competitors: [], aeroleadsPresent: false, bestPosition: 1, pageType: "listicle" }), null);
    assert.equal(scoreOpportunity({ competitors: ["Apollo", "Lusha"], aeroleadsPresent: false, bestPosition: 1, pageType: "listicle" }), 16 + 20 + 20);
    assert.equal(scoreOpportunity({ competitors: ["Apollo"], aeroleadsPresent: false, bestPosition: 10, pageType: "other" }), 8 + 2);
    assert.equal(scoreOpportunity({ competitors: ["Apollo", "Lusha"], aeroleadsPresent: false, bestPosition: 1, pageType: "listicle", vendorBlog: true }), 56 - 20);
  });
});

describe("facts and pitches", () => {
  const facts = extractAeroFacts(
    `<main><table><tr><th></th><th>AeroLeads</th><th>Apollo.io</th></tr><tr><td>Starting price</td><td>$49 a month, no per-user pricing</td><td>$49-119</td></tr></table>
     <p>Start with 10 free credits. No credit card required.</p><p>Apollo charges per seat, which adds up fast.</p></main>`,
    "https://aeroleads.com/x",
    1,
  );
  it("keeps AeroLeads lines and drops competitor claims", () => {
    assert.deepEqual(facts.map((f) => f.text), ["Starting price: $49 a month, no per-user pricing", "Start with 10 free credits. No credit card required."]);
  });
  const input = { title: "12 Best Apollo Alternatives", url: "https://blog.example.com/a", host: "blog.example.com", competitors: ["Lusha" as const], author: null, facts };
  const body = (extra: string) =>
    `Hi there, I enjoyed "12 Best Apollo Alternatives" and saw it covers Lusha. AeroLeads could fit: plans start at $49 a month with no per-user pricing. ${extra} Have a look: ${utmLink("blog.example.com")} Thanks, [Your name], AeroLeads`;
  it("accepts a draft whose numbers come from cited facts", () => {
    assert.equal(verifyPitch({ subject: "Idea for your Apollo alternatives list", body: body("You can start with 10 free credits."), fact_ids: ["F1", "F2"] }, input), null);
  });
  it("rejects invented numbers, unknown facts and missing titles", () => {
    assert.match(verifyPitch({ subject: "Hi", body: body("Over 5000 teams use it."), fact_ids: ["F1", "F2"] }, input)!, /5000/);
    assert.match(verifyPitch({ subject: "Hi", body: body(""), fact_ids: ["F9"] }, input)!, /unknown fact/);
    assert.match(verifyPitch({ subject: "Hi", body: body("").replace('"12 Best Apollo Alternatives"', "your list"), fact_ids: ["F1"] }, input)!, /title/);
    assert.match(verifyPitch({ subject: "Hi", body: body("Write to sales@aeroleads.com."), fact_ids: ["F1"] }, input)!, /email/);
  });
  it("builds the UTM link", () => {
    assert.equal(utmLink("www.blog.example.com"), "https://aeroleads.com/?utm_source=outreach&utm_content=blog.example.com");
  });
});

describe("report", () => {
  const base: GapPage = {
    url: "",
    host: "x.com",
    searchTitle: "t",
    keywords: ["k"],
    bestPosition: 1,
    fetchStatus: "ok",
    httpStatus: 200,
    finalUrl: null,
    title: "t",
    pageType: "listicle",
    wordCount: 900,
    competitors: [],
    aeroleadsPresent: false,
    vendorBlog: false,
    vendorReason: null,
    score: null,
    rank: null,
    error: null,
  };
  const pages: GapPage[] = [
    { ...base, url: "https://a.com", competitors: ["Apollo", "Lusha"], score: 56, rank: 1 },
    { ...base, url: "https://b.com", competitors: ["Apollo"], aeroleadsPresent: true },
    { ...base, url: "https://c.com", fetchStatus: "challenged", httpStatus: 403 },
  ];
  it("counts missing pages among those listing competitors", () => {
    const r = buildGapReport(pages);
    assert.deepEqual([r.fetched, r.readable, r.withCompetitors, r.missing, r.withAeroLeads], [3, 2, 2, 1, 1]);
    assert.deepEqual(r.brandCounts.slice(0, 2), [
      { brand: "Apollo", pages: 2 },
      { brand: "AeroLeads", pages: 1 },
    ]);
  });
  it("adds private columns only when given", () => {
    assert.ok(!gapsCsv(pages, null).split("\r\n")[0].includes("author"));
    assert.ok(gapsCsv(pages, []).split("\r\n")[0].includes("author"));
  });
});

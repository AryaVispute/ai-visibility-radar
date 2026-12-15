import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DISCLOSURE, replyUtmLink, verifyReply, withDisclosure } from "../lib/actions/community/reply";
import { buildCommunityReport, communityCsv, filterThreads } from "../lib/actions/community/report";
import {
  redirectLookups,
  applyResolved,
  matchDirectUrl,
  resolveQuery,
  brandsIn,
  canonicalThreadUrl,
  cleanTitle,
  communityOf,
  intentOf,
  isOnTopic,
  MAX_SEARCHES,
  parseComments,
  parseResultDate,
  QUERIES,
  rankThreads,
  scoreThread,
  threadExcludeReason,
  threadsFrom,
} from "../lib/actions/community/threads";
import type { Thread } from "../lib/actions/community/types";
import { appendLog, logLine, MAX_LOG_LINES } from "../lib/actions/run-log";
import { registrableDomain, toolNameKeys, vendorByDomain } from "../lib/actions/vendors";

const NOW = new Date("2026-12-14T12:00:00Z");
const facts = [
  { id: "F1", text: "Verified emails and phone numbers for 650M+ professionals", sourceUrl: "https://aeroleads.com/" },
  { id: "F2", text: "Every new account gets 10 free credits", sourceUrl: "https://aeroleads.com/pricing" },
];
const thread: Thread = {
  url: "https://www.reddit.com/r/sales/comments/abc123/best_email_finder",
  platform: "reddit",
  community: "r/sales",
  title: "Best email finder for a small team?",
  snippet: "We tried Apollo and Lusha but the data bounced a lot.",
  postedAt: null,
  dateText: "past 6 months",
  comments: 10,
  queries: ["best email finder"],
  bestPosition: 1,
  competitors: ["Apollo", "Lusha"],
  aeroleadsNamed: false,
  intent: "recommendation",
  score: 0,
  rank: null,
};

describe("community searches", () => {
  it("stays under the search cap and covers both platforms", () => {
    assert.ok(QUERIES.length <= MAX_SEARCHES);
    assert.ok(QUERIES.some((q) => q.platform === "reddit") && QUERIES.some((q) => q.platform === "quora"));
  });
});

describe("reading a result", () => {
  it("keeps Reddit threads and Quora questions only", () => {
    assert.equal(threadExcludeReason("https://www.reddit.com/r/sales/comments/abc/x/", "reddit"), null);
    assert.match(threadExcludeReason("https://www.reddit.com/r/sales/", "reddit")!, /not a Reddit thread/);
    assert.match(threadExcludeReason("https://www.reddit.com/user/someone/", "reddit")!, /not a Reddit thread/);
    assert.equal(threadExcludeReason("https://www.quora.com/What-is-the-best-email-finder", "quora"), null);
    assert.match(threadExcludeReason("https://www.quora.com/profile/Someone", "quora")!, /not a Quora question/);
    assert.match(threadExcludeReason("https://salestools.quora.com/post", "quora")!, /Space/);
    assert.equal(threadExcludeReason("https://www.google.com/goto?url=CAES", "reddit"), null);
  });
  it("canonicalizes URLs and reads the subreddit", () => {
    assert.equal(canonicalThreadUrl("https://old.reddit.com/r/sales/comments/abc/x/?utm_source=share#c"), "https://www.reddit.com/r/sales/comments/abc/x");
    assert.equal(canonicalThreadUrl("https://www.quora.com/What-is-X/answer/Jane-Doe"), "https://www.quora.com/What-is-X");
    assert.equal(communityOf("https://www.reddit.com/r/coldemail/comments/abc/x", "reddit"), "r/coldemail");
    assert.equal(communityOf("https://www.google.com/goto?url=CAES", "reddit"), null);
  });
  it("cleans titles, dates and comment counts", () => {
    assert.equal(cleanTitle("Best email finder? : r/sales"), "Best email finder?");
    assert.equal(cleanTitle("What is the best email finder? - Quora"), "What is the best email finder?");
    assert.equal(parseResultDate("3 days ago", NOW), "2026-12-11");
    assert.equal(parseResultDate("Mar 2, 2026", NOW), "2026-03-02");
    assert.equal(parseResultDate("whenever", NOW), null);
    assert.equal(parseComments("10+ comments"), 10);
    assert.equal(parseComments("1 comment"), 1);
    assert.equal(parseComments("reddit.com › r › sales"), null);
  });
});

describe("brands and intent", () => {
  it("matches distinctive brands in any case, common words only capitalized", () => {
    assert.deepEqual(brandsIn("switching from zoominfo to lusha").competitors, ["Lusha", "ZoomInfo"]);
    assert.deepEqual(brandsIn("I'm a job hunter looking at apollo missions").competitors, []);
    assert.deepEqual(brandsIn("Apollo vs Hunter.io").competitors, ["Apollo", "Hunter"]);
    assert.equal(brandsIn("Has anyone tried aeroleads?").aeroleads, true);
  });
  it("labels intent", () => {
    assert.equal(intentOf("Apollo vs Lusha for SDRs", "", 2), "comparison");
    assert.equal(intentOf("Any good alternative to ZoomInfo?", "", 1), "recommendation");
    assert.equal(intentOf("Lusha is a total scam", "", 1), "complaint");
    assert.equal(intentOf("My first month as an SDR", "nothing here", 0), "other");
  });
});

describe("topic filter", () => {
  it("drops threads with no sales or contact-data words", () => {
    const hit = { keyword: "Apollo alternative", position: 1, url: "https://www.quora.com/What-made-Jim-Lovells-leadership-during-Apollo-13-so-remarkable", title: "What made Jim Lovell's leadership during Apollo 13 so remarkable?", snippet: "He kept the crew calm.", platform: "quora" as const };
    const { threads, excluded } = threadsFrom([hit], NOW);
    assert.equal(threads.length, 0);
    assert.match(excluded[0].reason, /off-topic/);
    assert.equal(threadsFrom([{ ...hit, url: "https://www.quora.com/Is-Apollo-good-for-B2B-leads", title: "Is Apollo good for B2B leads?" }], NOW).threads.length, 1);
    assert.equal(isOnTopic("Free alternative to Apollo?", "I have zero budget"), true);
    assert.equal(isOnTopic("Why didn't the Apollo missions change the title?", "Lunar Module Pilot"), false);
  });
});

describe("scoring and ranking", () => {
  it("rewards recency, intent, competitors and a missing AeroLeads", () => {
    const base = { postedAt: "2026-12-10", intent: "recommendation" as const, competitors: ["Apollo" as const], aeroleadsNamed: false, bestPosition: 1 };
    assert.equal(scoreThread(base, NOW), 30 + 30 + 8 + 10 + 6);
    assert.equal(scoreThread({ ...base, aeroleadsNamed: true }, NOW), 30 + 30 + 8 + 6);
    assert.equal(scoreThread({ ...base, postedAt: null }, NOW), 14 + 30 + 8 + 10 + 6);
    assert.equal(scoreThread({ ...base, postedAt: "2026-01-01" }, NOW), 0 + 30 + 8 + 10 + 6);
  });
  it("never ranks threads without buying intent", () => {
    const ranked = rankThreads([{ ...thread, intent: "other", score: 99 }, { ...thread, url: "b", score: 50 }]);
    assert.equal(ranked[0].rank, null);
    assert.equal(ranked[1].rank, 1);
  });
  it("merges a redirect result into the direct URL of the same thread", () => {
    const hit = { keyword: "q", position: 2, url: "https://www.google.com/goto?url=AAA", title: "Best email finder? : r/sales", snippet: "Apollo?", platform: "reddit" as const };
    const { threads } = threadsFrom([hit, { ...hit, position: 5, url: "https://www.reddit.com/r/sales/comments/abc/best_email_finder/", keyword: "q2" }], NOW);
    assert.equal(threads.length, 1);
    assert.equal(threads[0].community, "r/sales");
    assert.deepEqual(threads[0].queries, ["q", "q2"]);
  });
});

describe("redirect links", () => {
  const goto = { ...thread, url: "https://www.google.com/goto?url=AAA", community: null, title: "any good free email finder tool? don't want to pay $200/mo ..." };
  it("searches the exact title on the thread's site, without the ellipsis", () => {
    assert.equal(resolveQuery(goto), `site:reddit.com "any good free email finder tool don't want to pay"`);
  });
  it("accepts only a direct thread URL whose title matches", () => {
    const direct = "https://www.reddit.com/r/work/comments/1w4zet0/any_good_free_email_finder_tool/";
    assert.equal(matchDirectUrl(goto, [{ url: "https://www.google.com/goto?url=BBB", title: goto.title }, { url: "https://www.reddit.com/r/sales/comments/x1/other/", title: "Best email finder? : r/sales" }]), null);
    assert.equal(matchDirectUrl(goto, [{ url: direct, title: "any good free email finder tool? don't want to pay $200/mo for apollo : r/work" }]), direct.replace(/\/$/, ""));
    assert.equal(matchDirectUrl(goto, [{ url: "https://www.reddit.com/r/work/", title: goto.title }]), null);
    const full = { ...goto, title: "What tools are you using?" };
    assert.equal(matchDirectUrl(full, [{ url: "https://www.reddit.com/r/SaaS/comments/1jz/what_tools/", title: "What tools are you using on a daily for work : r/SaaS" }]), null);
    assert.ok(matchDirectUrl(full, [{ url: "https://www.reddit.com/r/SaaS/comments/1jz/what_tools/", title: "What tools are you using? : r/SaaS" }]));
  });
  it("counts lookups from the run log", () => {
    assert.equal(redirectLookups(["x", "2026-12-15T03:00:00Z Redirect links: 71 found, 15 resolved with 15 searches, 56 dropped", "Redirect links: 2 found, 1 resolved with 2 searches, 1 dropped"]), 17);
  });
  it("swaps in resolved URLs, merges duplicates and drops the rest", () => {
    const known = { ...thread, url: "https://www.reddit.com/r/sales/comments/abc/best" };
    const other = { ...goto, url: "https://www.google.com/goto?url=CCC" };
    const dup = { ...goto, url: "https://www.google.com/goto?url=DDD", queries: ["q9"] };
    const skipped = { ...goto, url: "https://www.google.com/goto?url=EEE" };
    const r = applyResolved([known, goto, other, dup, skipped], new Map([[goto.url, "https://www.reddit.com/r/work/comments/1w4zet0/x"], [other.url, null], [dup.url, known.url]]));
    assert.deepEqual(r.threads.map((t) => t.url), [known.url, "https://www.reddit.com/r/work/comments/1w4zet0/x"]);
    assert.equal(r.threads[1].community, "r/work");
    assert.ok(r.threads[0].queries.includes("q9"));
    assert.equal(r.dropped.length, 2);
    assert.match(r.dropped[1].reason, /not looked up/);
  });
});

describe("reply checks", () => {
  const input = { thread, facts };
  const link = replyUtmLink(thread);
  const good = (body: string, ids = ["F1"]) => ({ reply: `${body}\n\n${DISCLOSURE}`, fact_ids: ids });
  const text =
    "If your main problem is bounces, test each tool on a small sample of contacts you already know before paying. Apollo is a large all-in-one database, Lusha leans on a browser extension. AeroLeads is another option: it has verified emails and phone numbers for 650M+ professionals. " +
    link;
  it("builds the UTM link per community", () => {
    assert.equal(link, "https://aeroleads.com/?utm_source=reddit&utm_content=r-sales");
    assert.equal(replyUtmLink({ platform: "quora", community: null }), "https://aeroleads.com/?utm_source=quora&utm_content=quora");
  });
  it("accepts a fair reply with a disclosure", () => assert.equal(verifyReply(good(text), input), null));
  it("rejects a missing disclosure", () => assert.match(verifyReply({ reply: text, fact_ids: ["F1"] }, input)!, /disclosure/));
  it("adds the exact disclosure line whatever the model wrote", () => {
    assert.ok(withDisclosure("Answer.\n\nDisclosure: I work for AeroLeads").endsWith(`Answer.\n\n${DISCLOSURE}`));
    assert.equal(withDisclosure("Answer."), `Answer.\n\n${DISCLOSURE}`);
    assert.equal(withDisclosure("It has free credits (F26). Disclosure: I work at AeroLeads. Try it."), `It has free credits. Try it.\n\n${DISCLOSURE}`);
    assert.equal(verifyReply({ reply: withDisclosure(`${text}\n(Disclosure: I'm with AeroLeads.)`), fact_ids: ["F1"] }, input), null);
  });
  it("rejects invented numbers and prices", () => {
    assert.match(verifyReply(good(`${text} It is 95% accurate.`), input)!, /number 95/);
    assert.match(verifyReply(good(`${text} It is 3x faster.`), input)!, /number 3/);
    assert.equal(verifyReply(good(`Compare 2 or 3 tools first. ${text}`), input), null);
    assert.match(verifyReply(good(`${text.replace("650M+", "lots of")} Plans cost $ less.`), input)!, /price/);
  });
  it("rejects other links, emails and vote requests", () => {
    assert.match(verifyReply(good(`${text} See https://example.com too.`), input)!, /link other/);
    assert.match(verifyReply(good(`${text} Write to me at a@b.com.`), input)!, /email/);
    assert.match(verifyReply(good(`${text} Upvote if this helped.`), input)!, /votes/);
  });
  it("needs a fact when it names AeroLeads, and no link when it doesn't", () => {
    assert.match(verifyReply(good(text, []), input)!, /without citing/);
    assert.match(verifyReply(good(`Test tools on a small sample first; Apollo and Lusha both work for many teams. Ask for a trial and compare bounce rates on contacts you know. ${link}`, []), input)!, /link without/);
  });
});

describe("community report", () => {
  it("counts and filters", () => {
    const list = [thread, { ...thread, url: "q", platform: "quora" as const, community: null, intent: "comparison" as const, competitors: ["ZoomInfo" as const], rank: 1 }];
    const r = buildCommunityReport(list);
    assert.equal(r.threads, 2);
    assert.equal(r.byPlatform.quora, 1);
    assert.equal(r.buying, 2);
    assert.equal(r.competitorCounts[0].brand, "Apollo");
    assert.equal(filterThreads(list, { platform: "quora", intent: null, competitor: null }).length, 1);
    assert.equal(filterThreads(list, { platform: null, intent: null, competitor: "Lusha" }).length, 1);
  });
  it("puts drafts in the CSV only for admins", () => {
    assert.ok(!communityCsv([thread], null).includes("draft_reply"));
    assert.ok(communityCsv([thread], [{ url: thread.url, reply: "Hi", factIds: [], mentionsAeroLeads: false, model: null, status: "ok", note: null }]).split("\r\n")[0].includes("draft_reply"));
  });
});

describe("vendor domains", () => {
  const keys = toolNameKeys(["Datanyze", "Capterra", "Skrapp.io"]);
  it("tags sales-tool companies and leaves publishers alone", () => {
    assert.equal(vendorByDomain("www.lemlist.com", keys), "known vendor");
    assert.equal(vendorByDomain("blog.datacaptive.com", keys), "known vendor");
    assert.equal(vendorByDomain("skrapp.io", keys), "known vendor");
    assert.equal(vendorByDomain("www.capterra.com", keys), null);
    assert.equal(vendorByDomain("g2.com", keys), null);
    assert.equal(vendorByDomain("justalternativeto.com", keys), null);
    assert.equal(vendorByDomain("lusha.com", keys), "tool name");
  });
  it("reads the registrable domain", () => {
    assert.equal(registrableDomain("blog.datacaptive.com"), "datacaptive.com");
    assert.equal(registrableDomain("www.example.co.uk"), "example.co.uk");
  });
});

describe("run logs", () => {
  it("timestamps lines and caps the stored log", () => {
    assert.equal(logLine("Searched", new Date("2026-12-14T09:05:03Z")), "09:05:03 Searched");
    const long = appendLog([], Array.from({ length: MAX_LOG_LINES + 100 }, (_, i) => `l${i}`));
    assert.equal(long.length, MAX_LOG_LINES);
    assert.equal(long[0], "l0");
    assert.match(long[50], /lines omitted/);
    assert.equal(long.at(-1), `l${MAX_LOG_LINES + 99}`);
  });
});

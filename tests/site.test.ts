import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIVE_URL, siteUrl } from "../lib/site";

describe("siteUrl (metadataBase)", () => {
  it("uses a real APP_URL", () => {
    assert.equal(siteUrl("https://preview.radar.aryaaa.in").origin, "https://preview.radar.aryaaa.in");
  });
  it("falls back to the live site when unset, blank, a placeholder or malformed", () => {
    for (const raw of [undefined, "", "  ", "https://example.com", "https://www.example.com/", "http://site.test", "not a url", "ftp://radar.aryaaa.in"]) {
      assert.equal(siteUrl(raw).origin, new URL(LIVE_URL).origin, String(raw));
    }
  });
});

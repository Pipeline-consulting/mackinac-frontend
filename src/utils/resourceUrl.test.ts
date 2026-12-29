import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { isWebsiteUrl, sameUrlVariants } from "./resourceUrl.ts";

describe("sameUrlVariants", () => {
  it("matches a URL with and without its trailing slash", () => {
    assert.deepEqual(sameUrlVariants("https://example.com/"), ["https://example.com/", "https://example.com"]);
    assert.deepEqual(sameUrlVariants("https://example.com"), ["https://example.com", "https://example.com/"]);
    assert.deepEqual(sameUrlVariants(" https://example.com/a/b "), ["https://example.com/a/b", "https://example.com/a/b/"]);
  });

  it("toggles the slash on the path, keeping the query and fragment", () => {
    assert.deepEqual(sameUrlVariants("https://x.com/a?b=1"), ["https://x.com/a?b=1", "https://x.com/a/?b=1"]);
    assert.deepEqual(sameUrlVariants("https://x.com/a/?b=1#s"), ["https://x.com/a/?b=1#s", "https://x.com/a?b=1#s"]);
    assert.deepEqual(sameUrlVariants("https://x.com/p#sec"), ["https://x.com/p#sec", "https://x.com/p/#sec"]);
  });

  it("keeps the link as written, and returns nothing for a blank one", () => {
    // The stored spelling may differ from the browser's normal form (case, port).
    assert.ok(sameUrlVariants("HTTPS://Example.com/A").includes("HTTPS://Example.com/A"));
    assert.deepEqual(sameUrlVariants("not a url"), ["not a url"]);
    assert.deepEqual(sameUrlVariants("   "), []);
  });
});

describe("isWebsiteUrl (PIP-1626)", () => {
  // The page this runs in: a staging copy of the app.
  const page = { origin: "https://staging.example.com", hostname: "staging.example.com" };
  const saved = { window: (globalThis as { window?: unknown }).window, location: (globalThis as { location?: unknown }).location };
  before(() => {
    Object.assign(globalThis, { window: { location: page }, location: page });
  });
  after(() => {
    Object.assign(globalThis, saved);
    if (saved.window === undefined) delete (globalThis as { window?: unknown }).window;
    if (saved.location === undefined) delete (globalThis as { location?: unknown }).location;
  });

  it("is true for a page on another website", () => {
    assert.equal(isWebsiteUrl("https://www.epa.gov/wetlands"), true);
    assert.equal(isWebsiteUrl("http://www.legislature.mi.gov/doc.aspx?mcl-324-101"), true);
    // A scheme is case-insensitive, and a link keeps the case it was written in.
    assert.equal(isWebsiteUrl("HTTPS://www.epa.gov/wetlands"), true);
    // An article on the Center's public site is a web page, not a page of the app.
    assert.equal(isWebsiteUrl("https://www.mackinac.org/news/some-article"), true);
  });

  it("is false for the app's own pages, relative or absolute, under any of its hosts", () => {
    assert.equal(isWebsiteUrl("/regulation/abc"), false);
    assert.equal(isWebsiteUrl("https://staging.example.com/feed?bill_id=1"), false);
    assert.equal(isWebsiteUrl("https://research.mackinac.org/library"), false);
    assert.equal(isWebsiteUrl("HTTPS://research.mackinac.org/library"), false);
    assert.equal(isWebsiteUrl("https://mackinac-center.pipeline.app/document/abc"), false);
    assert.equal(isWebsiteUrl("http://localhost:8080/chat"), false);
  });

  it("is false for a document page on another of the app's hosts (PIP-1713)", () => {
    assert.equal(isWebsiteUrl("https://staging--mackinac-cen.netlify.app/regulation/69d91f52baa9c886b8b1f972"), false);
    assert.equal(isWebsiteUrl("https://old-host.example/document/3d60c44e-352d-404d-a739-a6fefeeb1f66"), false);
    // Not a document id: another site's page.
    assert.equal(isWebsiteUrl("https://www.federalregister.gov/regulation/2025-01234"), true);
  });

  it("is false for addresses that are not web pages", () => {
    assert.equal(isWebsiteUrl("mailto:someone@example.com"), false);
    assert.equal(isWebsiteUrl("tel:5175551234"), false);
    assert.equal(isWebsiteUrl("javascript:alert(1)"), false);
    assert.equal(isWebsiteUrl("#section"), false);
    assert.equal(isWebsiteUrl(""), false);
  });

  it("is false for an address that cannot be read", () => {
    assert.equal(isWebsiteUrl("https://"), false);
  });
});

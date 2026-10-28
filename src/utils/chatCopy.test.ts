import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { copyableUrl, numberSources } from "./chatCopy.ts";

const ORIGIN = "https://research.mackinac.org";

describe("copyableUrl", () => {
  it("makes an app-relative citation absolute and drops the conversation id", () => {
    assert.equal(
      copyableUrl(
        "/regulation/69d91f52baa9c886b8b1f972?conversation=conv_1792683417363_s1fcveclo&from=chat",
        ORIGIN
      ),
      "https://research.mackinac.org/regulation/69d91f52baa9c886b8b1f972"
    );
  });

  it("cleans a link that was already absolute", () => {
    assert.equal(
      copyableUrl(
        "https://research.mackinac.org/regulation/abc?conversation=conv_1&from=chat",
        ORIGIN
      ),
      "https://research.mackinac.org/regulation/abc"
    );
    assert.equal(
      copyableUrl("https://mackinac-center.pipeline.app/regulation/abc", ORIGIN),
      "https://mackinac-center.pipeline.app/regulation/abc"
    );
  });

  it("keeps the other query params and the fragment of an internal link", () => {
    assert.equal(
      copyableUrl("/regulation/abc?section=2&conversation=conv_1&from=chat#top", ORIGIN),
      "https://research.mackinac.org/regulation/abc?section=2#top"
    );
  });

  it("leaves a from param alone unless it is the chat marker", () => {
    assert.equal(
      copyableUrl("/library?from=search&conversation=conv_1", ORIGIN),
      "https://research.mackinac.org/library?from=search"
    );
  });

  it("uses the page origin for relative links, so staging links stay on staging", () => {
    assert.equal(
      copyableUrl("/regulation/abc?conversation=c", "http://127.0.0.1:8080"),
      "http://127.0.0.1:8080/regulation/abc"
    );
  });

  it("does not touch the query of an external link", () => {
    const external =
      "https://www.legislature.mi.gov/Bills/Bill?ObjectName=2025-HB-4033&conversation=keep&from=chat";
    assert.equal(copyableUrl(external, ORIGIN), external);
  });

  it("does not treat a look-alike host as ours", () => {
    const lookalike = "https://notmackinac.org.evil.example/p?conversation=x";
    assert.equal(copyableUrl(lookalike, ORIGIN), lookalike);
  });

  it("drops what is not a usable link, and keeps in-page, mail and phone links", () => {
    assert.equal(copyableUrl("", ORIGIN), null);
    assert.equal(copyableUrl(null, ORIGIN), null);
    assert.equal(copyableUrl("#section-2", ORIGIN), "#section-2");
    assert.equal(copyableUrl("javascript:alert(1)", ORIGIN), null);
    assert.equal(copyableUrl("data:text/html,x", ORIGIN), null);
    assert.equal(copyableUrl("mailto:a@mackinac.org", ORIGIN), "mailto:a@mackinac.org");
    assert.equal(copyableUrl("tel:+15175551212", ORIGIN), "tel:+15175551212");
  });

  it("drops signed storage links, whose token would be handed out and expire", () => {
    assert.equal(
      copyableUrl(
        "https://abc.supabase.co/storage/v1/object/sign/uploads/u1/report.pdf?token=eyJhbGciOi",
        ORIGIN
      ),
      null
    );
  });

  it("resolves a document-relative link against the page, not the site root", () => {
    assert.equal(
      copyableUrl("section2.html", "https://example.gov/laws/act/index.html"),
      "https://example.gov/laws/act/section2.html"
    );
  });

  it("returns null for a bad base instead of throwing", () => {
    assert.equal(copyableUrl("/regulation/abc", "not a url"), null);
  });
});

describe("numberSources", () => {
  it("numbers links in order of first appearance", () => {
    const { numbers, sources } = numberSources([
      { url: "https://a.example/1", label: "First" },
      { url: "https://a.example/2", label: "Second" },
    ]);
    assert.deepEqual(numbers, [1, 2]);
    assert.deepEqual(sources, [
      { n: 1, url: "https://a.example/1", label: "First" },
      { n: 2, url: "https://a.example/2", label: "Second" },
    ]);
  });

  it("gives a source cited twice one number and its first label", () => {
    const { numbers, sources } = numberSources([
      { url: "https://a.example/1", label: "MCL 123.45" },
      { url: "https://a.example/2", label: "HB 4033" },
      { url: "https://a.example/1", label: "that section" },
    ]);
    assert.deepEqual(numbers, [1, 2, 1]);
    assert.equal(sources.length, 2);
    assert.equal(sources[0].label, "MCL 123.45");
  });

  it("falls back to the URL when a link has no text", () => {
    const { sources } = numberSources([{ url: "https://a.example/1", label: "  " }]);
    assert.equal(sources[0].label, "https://a.example/1");
  });

  it("handles no links", () => {
    assert.deepEqual(numberSources([]), { numbers: [], sources: [] });
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fragmentId, joinInFlight, linkTitle, menuPosition, withoutTrailingPunctuation } from "./linkActions.ts";

describe("joinInFlight", () => {
  it("starts once while the first call is still running", async () => {
    const running = new Map<string, Promise<string>>();
    let starts = 0;
    let finish!: (id: string) => void;
    const start = () => {
      starts += 1;
      return new Promise<string>((resolve) => (finish = resolve));
    };
    const first = joinInFlight(running, "p1 example.org/a", start);
    const second = joinInFlight(running, "p1 example.org/a", start);
    assert.equal(starts, 1);
    assert.deepEqual([first.joined, second.joined], [false, true]);
    finish("link-1");
    assert.deepEqual(await Promise.all([first.result, second.result]), ["link-1", "link-1"]);
  });

  it("starts again once the first call is done", async () => {
    const running = new Map<string, Promise<number>>();
    let starts = 0;
    await joinInFlight(running, "k", async () => ++starts).result;
    assert.equal(running.size, 0);
    const again = joinInFlight(running, "k", async () => ++starts);
    assert.equal(again.joined, false);
    assert.equal(await again.result, 2);
  });

  it("keeps other links and projects apart", () => {
    const running = new Map<string, Promise<number>>();
    const never = () => new Promise<number>(() => {});
    joinInFlight(running, "p1 example.org/a", never);
    assert.equal(joinInFlight(running, "p2 example.org/a", never).joined, false);
    assert.equal(joinInFlight(running, "p1 example.org/b", never).joined, false);
  });

  it("forgets a call that failed, so it can be tried again", async () => {
    const running = new Map<string, Promise<number>>();
    await assert.rejects(joinInFlight(running, "k", () => Promise.reject(new Error("offline"))).result);
    assert.equal(running.size, 0);
  });
});

describe("withoutTrailingPunctuation", () => {
  it("drops the punctuation that ends a sentence", () => {
    assert.equal(withoutTrailingPunctuation("https://example.com/page."), "https://example.com/page");
    assert.equal(withoutTrailingPunctuation("https://example.com/page,"), "https://example.com/page");
    assert.equal(withoutTrailingPunctuation("https://example.com/page?!"), "https://example.com/page");
    assert.equal(withoutTrailingPunctuation("https://example.com/page.;:"), "https://example.com/page");
  });

  it("keeps punctuation inside the address", () => {
    assert.equal(withoutTrailingPunctuation("https://example.com/a.b/c?x=1&y=2"), "https://example.com/a.b/c?x=1&y=2");
    assert.equal(withoutTrailingPunctuation("https://example.com/page.html"), "https://example.com/page.html");
    assert.equal(withoutTrailingPunctuation("https://example.com/"), "https://example.com/");
  });
});

describe("fragmentId", () => {
  it("is the id a jump link points at", () => {
    assert.equal(fragmentId("#notes"), "notes");
    assert.equal(fragmentId("#section-2.1"), "section-2.1");
  });

  it("decodes the address", () => {
    assert.equal(fragmentId("#a%20b"), "a b");
    assert.equal(fragmentId("#caf%C3%A9"), "café");
  });

  it("is empty for a bare #", () => {
    assert.equal(fragmentId("#"), "");
  });

  it("uses an address that does not decode as written", () => {
    assert.equal(fragmentId("#100%"), "100%");
    assert.equal(fragmentId("#%E0%A4%A"), "%E0%A4%A");
  });
});

describe("menuPosition", () => {
  const menu = { width: 300, height: 44 };
  const viewport = { width: 1200, height: 800 };

  it("centres the menu under the click", () => {
    assert.deepEqual(menuPosition({ x: 600, y: 300 }, menu, viewport), { left: 450, top: 308 });
  });

  it("keeps the menu inside the left and right edges", () => {
    assert.equal(menuPosition({ x: 10, y: 300 }, menu, viewport).left, 8);
    assert.equal(menuPosition({ x: 1195, y: 300 }, menu, viewport).left, 1200 - 300 - 8);
  });

  it("goes above the click when there is no room below", () => {
    assert.equal(menuPosition({ x: 600, y: 790 }, menu, viewport).top, 790 - 44 - 8);
    assert.equal(menuPosition({ x: 600, y: 741 }, menu, viewport).top, 741 - 44 - 8);
  });

  it("stays below when it just fits", () => {
    assert.equal(menuPosition({ x: 600, y: 740 }, menu, viewport).top, 740 + 8);
  });

  it("stays on screen when neither side fits", () => {
    const tiny = { width: 300, height: 100 };
    assert.equal(menuPosition({ x: 100, y: 60 }, tiny, { width: 400, height: 120 }).top, 8);
  });

  it("stays at the margin when the menu is wider than the viewport", () => {
    assert.equal(menuPosition({ x: 100, y: 100 }, { width: 500, height: 44 }, { width: 360, height: 640 }).left, 8);
  });
});

describe("linkTitle", () => {
  it("closes up whitespace and trims", () => {
    assert.equal(linkTitle("  Read\n   the   report \t"), "Read the report");
  });

  it("is empty for a link with no text, so its address titles the saved link", () => {
    for (const text of [null, undefined, "", "   \n "]) assert.equal(linkTitle(text), "");
  });

  it("is empty when the text is just the address, so a long address is kept whole", () => {
    const long = `https://example.com/${"a".repeat(240)}`;
    assert.equal(linkTitle(long, long), "");
    assert.equal(linkTitle("https://example.com", "https://example.com", "https://example.com/"), "");
    assert.equal(linkTitle(" https://example.com/x ", null, "https://example.com/x"), "");
  });

  it("keeps text that only mentions the address", () => {
    assert.equal(linkTitle("See https://example.com", "https://example.com"), "See https://example.com");
    assert.equal(linkTitle("Read the report", "https://example.com/report"), "Read the report");
  });

  it("cuts a link that wraps a whole card of text", () => {
    const long = linkTitle("word ".repeat(100));
    assert.equal(long.length, 200);
    assert.ok(long.endsWith("…"));
    assert.equal(linkTitle("a".repeat(200)), "a".repeat(200));
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sameUrlVariants } from "./resourceUrl.ts";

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

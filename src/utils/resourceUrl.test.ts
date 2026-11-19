import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sameUrlVariants } from "./resourceUrl.ts";

describe("sameUrlVariants", () => {
  it("matches a URL with and without its trailing slash", () => {
    assert.deepEqual(sameUrlVariants("https://example.com/"), ["https://example.com/", "https://example.com"]);
    assert.deepEqual(sameUrlVariants("https://example.com"), ["https://example.com", "https://example.com/"]);
    assert.deepEqual(sameUrlVariants(" https://example.com/a/b "), ["https://example.com/a/b", "https://example.com/a/b/"]);
  });

  it("returns nothing for a blank URL", () => {
    assert.deepEqual(sameUrlVariants("   "), []);
  });
});

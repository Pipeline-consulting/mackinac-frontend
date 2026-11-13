import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BILLS_FEED_KEY, billsFeedKey, departmentsOfFeedKey } from "./billsFeedKey.ts";

describe("billsFeedKey", () => {
  it("puts the filters after the shared prefix", () => {
    const filters = { cycle: "2025-2026", department: ["labor"] };
    assert.deepEqual(billsFeedKey(filters), ["bills", "feed", filters]);
    assert.deepEqual(billsFeedKey(filters).slice(0, 2), [...BILLS_FEED_KEY]);
  });
});

describe("departmentsOfFeedKey", () => {
  it("reads back the department filter of a key built by billsFeedKey", () => {
    assert.deepEqual(departmentsOfFeedKey(billsFeedKey({ department: ["labor", "fiscal"] })), [
      "labor",
      "fiscal",
    ]);
  });

  it("is empty for a key with no department filter, or another query under the prefix", () => {
    assert.deepEqual(departmentsOfFeedKey(billsFeedKey({ cycle: "2025-2026" })), []);
    assert.deepEqual(departmentsOfFeedKey(billsFeedKey({ department: [] })), []);
    assert.deepEqual(departmentsOfFeedKey(["bills", "feed", "either-ids", "x", "2025-2026"]), []);
    assert.deepEqual(departmentsOfFeedKey(["bills", "feed"]), []);
  });
});

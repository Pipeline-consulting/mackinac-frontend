import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { followChanges } from "./departmentFollows.ts";

describe("followChanges", () => {
  it("adds the new departments and removes the dropped ones", () => {
    assert.deepEqual(followChanges(["education", "fiscal"], ["fiscal", "labor"]), {
      add: ["labor"],
      remove: ["education"],
    });
  });

  it("changes nothing when the set is the same, in any order", () => {
    assert.deepEqual(followChanges(["education", "fiscal"], ["fiscal", "education"]), {
      add: [],
      remove: [],
    });
  });

  it("follows from nothing and unfollows everything", () => {
    assert.deepEqual(followChanges([], ["labor"]), { add: ["labor"], remove: [] });
    assert.deepEqual(followChanges(["labor"], []), { add: [], remove: ["labor"] });
  });

  it("ignores a department listed twice", () => {
    assert.deepEqual(followChanges([], ["labor", "labor"]), { add: ["labor"], remove: [] });
  });
});

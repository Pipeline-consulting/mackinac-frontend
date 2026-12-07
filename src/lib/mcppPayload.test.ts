import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildMcppPayload, hasMcppChanges } from "./mcppPayload.ts";

const AT = "2026-12-07T12:00:00.000Z";

describe("buildMcppPayload", () => {
  it("stamps who and when only when the position is saved", () => {
    assert.deepEqual(buildMcppPayload("b1", { position: "support" }, "u1", AT), {
      bill_id: "b1",
      position: "support",
      set_by: "u1",
      set_at: AT,
    });
  });

  it("refuses a position save with no user, so the old setter is not kept", () => {
    assert.throws(() => buildMcppPayload("b1", { position: "oppose" }, undefined, AT), /Sign in required/);
  });

  it("saves priority, department and watch with no user", () => {
    assert.deepEqual(buildMcppPayload("b1", { priority: "low" }, undefined, AT), {
      bill_id: "b1",
      priority: "low",
    });
    assert.deepEqual(buildMcppPayload("b1", { departments: ["labor"] }, undefined, AT), {
      bill_id: "b1",
      department: ["labor"],
    });
    assert.deepEqual(buildMcppPayload("b1", { isWatched: false }, undefined, AT), {
      bill_id: "b1",
      is_watched: false,
    });
  });

  it("leaves the position stamp alone for priority, department and watch saves", () => {
    for (const patch of [{ priority: "high" as const }, { departments: [] }, { isWatched: true }]) {
      const payload = buildMcppPayload("b1", patch, "u1", AT);
      assert.equal("set_by" in payload, false);
      assert.equal("set_at" in payload, false);
    }
  });
});

describe("re-picking the saved position", () => {
  it("writes nothing, so the first setter and time stay", () => {
    const payload = buildMcppPayload("b1", { position: "support" }, "bob", AT, "support");
    assert.deepEqual(payload, { bill_id: "b1" });
    assert.equal(hasMcppChanges(payload), false);
  });

  it("does not need a user, since nothing is saved", () => {
    assert.deepEqual(buildMcppPayload("b1", { position: "neutral" }, undefined, AT, "neutral"), {
      bill_id: "b1",
    });
  });

  it("stamps a real change, and a bill with no saved position", () => {
    for (const current of ["oppose", null] as const) {
      const payload = buildMcppPayload("b1", { position: "support" }, "bob", AT, current);
      assert.deepEqual(payload, { bill_id: "b1", position: "support", set_by: "bob", set_at: AT });
      assert.equal(hasMcppChanges(payload), true);
    }
  });

  it("counts a priority, department or watch save as a change", () => {
    assert.equal(hasMcppChanges(buildMcppPayload("b1", { priority: "high" }, "bob", AT)), true);
    assert.equal(hasMcppChanges(buildMcppPayload("b1", { departments: [] }, "bob", AT)), true);
    assert.equal(hasMcppChanges(buildMcppPayload("b1", { isWatched: true }, "bob", AT)), true);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canAccessBillTracker, isAdmin } from "./roles.ts";

describe("isAdmin", () => {
  it("is true only with the admin role", () => {
    assert.equal(isAdmin({ roles: ["user", "admin"] }), true);
    assert.equal(isAdmin({ roles: ["user", "bill_tracker"] }), false);
    assert.equal(isAdmin({ roles: [] }), false);
    assert.equal(isAdmin({ roles: null }), false);
    assert.equal(isAdmin(null), false);
    assert.equal(isAdmin(undefined), false);
  });

  it("is separate from Bill Tracker access", () => {
    // Bill Tracker staff who are not admins use the roster but cannot change it.
    const staff = { roles: ["user", "bill_tracker"] };
    assert.equal(canAccessBillTracker(staff), true);
    assert.equal(isAdmin(staff), false);
    // An admin without the bill_tracker role does not get the feed from being admin.
    assert.equal(canAccessBillTracker({ roles: ["admin"] }), false);
  });
});

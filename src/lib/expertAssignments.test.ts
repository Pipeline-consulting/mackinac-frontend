import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareAssignments,
  countByState,
  daysWaiting,
  isLinkExpired,
  waitingLabel,
  type AssignmentState,
} from "./expertAssignments.ts";

function row(
  state: AssignmentState,
  requestedAt: string,
  respondedAt: string | null = null
) {
  return { state, requestedAt, respondedAt };
}

/** ISO string for a local wall-clock time, so the tests pass in any time zone. */
function local(month: number, day: number, hour: number): string {
  return new Date(2026, month - 1, day, hour).toISOString();
}

describe("daysWaiting", () => {
  const now = new Date(2026, 9, 23, 9).getTime();

  it("counts calendar days, matching the date shown on the card", () => {
    assert.equal(daysWaiting(local(10, 23, 1), now), 0);
    // Assigned late yesterday is 1 day, though fewer than 24 hours have passed.
    assert.equal(daysWaiting(local(10, 22, 23), now), 1);
    assert.equal(daysWaiting(local(10, 9, 12), now), 14);
  });

  it("counts a day across the daylight-saving change as one", () => {
    // US clocks fall back on Nov 1, 2026; elsewhere this is an ordinary span.
    assert.equal(daysWaiting(local(10, 31, 12), new Date(2026, 10, 2, 12).getTime()), 2);
  });

  it("never goes negative on clock skew or a bad date", () => {
    assert.equal(daysWaiting(local(10, 24, 12), now), 0);
    assert.equal(daysWaiting("not a date", now), 0);
  });
});

describe("isLinkExpired", () => {
  const now = Date.parse("2026-10-23T12:00:00Z");

  it("is true once the expiry has passed", () => {
    assert.equal(isLinkExpired("2026-10-23T11:59:59Z", now), true);
    assert.equal(isLinkExpired("2026-10-23T12:00:00Z", now), true);
    assert.equal(isLinkExpired("2026-11-20T12:00:00Z", now), false);
  });

  it("does not flag a missing or bad expiry", () => {
    assert.equal(isLinkExpired("", now), false);
    assert.equal(isLinkExpired("not a date", now), false);
  });
});

describe("waitingLabel", () => {
  it("reads naturally at each size", () => {
    assert.equal(waitingLabel(0), "Waiting since today");
    assert.equal(waitingLabel(1), "Waiting 1 day");
    assert.equal(waitingLabel(12), "Waiting 12 days");
  });
});

describe("compareAssignments", () => {
  it("puts outstanding above responded, longest-waiting first", () => {
    const rows = [
      row("responded", "2026-10-01T00:00:00Z", "2026-10-02T00:00:00Z"),
      row("outstanding", "2026-10-10T00:00:00Z"),
      row("responded", "2026-09-01T00:00:00Z", "2026-10-15T00:00:00Z"),
      row("outstanding", "2026-10-03T00:00:00Z"),
    ];
    const sorted = [...rows].sort(compareAssignments);
    assert.deepEqual(
      sorted.map((r) => [r.state, r.requestedAt.slice(0, 10)]),
      [
        ["outstanding", "2026-10-03"],
        ["outstanding", "2026-10-10"],
        ["responded", "2026-09-01"],
        ["responded", "2026-10-01"],
      ]
    );
  });
});

describe("countByState", () => {
  it("splits outstanding from responded", () => {
    assert.deepEqual(
      countByState([
        row("outstanding", "2026-10-03T00:00:00Z"),
        row("responded", "2026-10-01T00:00:00Z"),
        row("responded", "2026-10-02T00:00:00Z"),
      ]),
      { outstanding: 1, responded: 2 }
    );
  });
});

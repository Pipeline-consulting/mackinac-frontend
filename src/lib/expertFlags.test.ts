import assert from "node:assert/strict";
import test from "node:test";

import { badgeLabel, flagBlock, nextSeenMark } from "./expertFlags.ts";

const expert = { id: "e1", email: "Hohman@Mackinac.org" };

test("an unassigned, unflagged expert can be flagged", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: null,
      assignedEmail: null,
      flaggedExpertIds: ["e2"],
    }),
    null
  );
});

test("the assigned expert is blocked by id", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: "e1",
      assignedEmail: null,
      flaggedExpertIds: [],
    }),
    "assigned"
  );
});

test("a one-off assignee is blocked by email, ignoring case and spaces", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: null,
      assignedEmail: " hohman@mackinac.org ",
      flaggedExpertIds: [],
    }),
    "assigned"
  );
});

test("assigned wins over flagged", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: "e1",
      assignedEmail: null,
      flaggedExpertIds: ["e1"],
    }),
    "assigned"
  );
});

test("an already flagged expert is blocked", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: "e9",
      assignedEmail: "other@mackinac.org",
      flaggedExpertIds: ["e1"],
    }),
    "flagged"
  );
});

test("the live request's roster id blocks too, even when the position row and email differ", () => {
  assert.equal(
    flagBlock({
      expert,
      assignedExpertId: null,
      requestExpertId: "e1",
      assignedEmail: "old-address@mackinac.org",
      flaggedExpertIds: [],
    }),
    "assigned"
  );
});

test("the first visit keeps the newest flag shown", () => {
  assert.equal(nextSeenMark(null, "2026-10-02T00:00:00.123456+00:00"), "2026-10-02T00:00:00.123456+00:00");
});

test("a newer flag moves the mark forward", () => {
  assert.equal(
    nextSeenMark("2026-10-01T00:00:00+00:00", "2026-10-03T00:00:00+00:00"),
    "2026-10-03T00:00:00+00:00"
  );
});

test("the server's microseconds are kept within the same millisecond", () => {
  assert.equal(
    nextSeenMark("2026-10-01T00:00:00.123000+00:00", "2026-10-01T00:00:00.123456+00:00"),
    "2026-10-01T00:00:00.123456+00:00"
  );
});

test("an older newest flag (one was removed) keeps the stored mark", () => {
  assert.equal(
    nextSeenMark("2026-10-03T00:00:00+00:00", "2026-10-01T00:00:00+00:00"),
    "2026-10-03T00:00:00+00:00"
  );
});

test("an empty radar or unreadable date keeps the stored mark", () => {
  assert.equal(nextSeenMark("2026-10-03T00:00:00+00:00", null), "2026-10-03T00:00:00+00:00");
  assert.equal(nextSeenMark(null, undefined), null);
  assert.equal(nextSeenMark("2026-10-03T00:00:00+00:00", "not a date"), "2026-10-03T00:00:00+00:00");
  assert.equal(nextSeenMark("garbage", "2026-10-03T00:00:00+00:00"), "2026-10-03T00:00:00+00:00");
});

test("the badge caps at 9+", () => {
  assert.equal(badgeLabel(3), "3");
  assert.equal(badgeLabel(9), "9");
  assert.equal(badgeLabel(10), "9+");
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_COMMITTEE,
  committeeMatch,
  groupByCommittee,
  listedCommitteeName,
  listedCommittees,
  parseCommitteeParam,
  remainingPageRanges,
} from "./billCommittees.ts";

describe("parseCommitteeParam", () => {
  it("reads a name, and a missing or blank param as all", () => {
    assert.equal(parseCommitteeParam("Health Policy"), "Health Policy");
    assert.equal(parseCommitteeParam(" Health Policy "), "Health Policy");
    assert.equal(parseCommitteeParam(null), "all");
    assert.equal(parseCommitteeParam("  "), "all");
  });
});

describe("committeeMatch", () => {
  it("matches a name in any capitalization, with LIKE's wildcards escaped", () => {
    assert.deepEqual(committeeMatch("Regulatory Reform"), { kind: "ilike", pattern: "Regulatory Reform" });
    assert.deepEqual(committeeMatch("Ways_and%Means\\"), { kind: "ilike", pattern: "Ways\\_and\\%Means\\\\" });
  });

  it("matches a name with a `*` exactly, since PostgREST would read it as a wildcard", () => {
    assert.deepEqual(committeeMatch("Finance * A bill"), { kind: "eq", value: "Finance * A bill" });
  });

  it("has no-committee and all", () => {
    assert.deepEqual(committeeMatch(NO_COMMITTEE), { kind: "none" });
    assert.equal(committeeMatch("all"), null);
  });
});

describe("listedCommittees", () => {
  it("counts capitalization-only variants as one committee, named as most bills store it", () => {
    const names = [
      ...Array(3).fill("Transportation and Infrastructure"),
      "Transportation And Infrastructure",
      "Health Policy",
      "Agriculture",
    ];
    assert.deepEqual(listedCommittees(names), [
      { name: "Agriculture", bills: 1 },
      { name: "Health Policy", bills: 1 },
      { name: "Transportation and Infrastructure", bills: 4 },
    ]);
  });

  it("names a tied committee the same way whatever order the bills come in", () => {
    const a = listedCommittees(["Energy And Environment", "Energy and Environment"]);
    const b = listedCommittees(["Energy and Environment", "Energy And Environment"]);
    assert.deepEqual(a, b);
    assert.equal(a[0].bills, 2);
  });

  it("leaves out blank names and sorts A–Z ignoring case", () => {
    assert.deepEqual(
      listedCommittees(["  ", "rules", "Appropriations", "The Whole"]).map((c) => c.name),
      ["Appropriations", "rules", "The Whole"]
    );
  });
});

describe("listedCommitteeName", () => {
  const committees = [{ name: "Health Policy", bills: 3 }];

  it("shows a link's committee as the list names it", () => {
    assert.equal(listedCommitteeName("health policy", committees), "Health Policy");
  });

  it("keeps all, none, an unlisted name, and anything before the list loads", () => {
    assert.equal(listedCommitteeName("all", committees), "all");
    assert.equal(listedCommitteeName(NO_COMMITTEE, committees), NO_COMMITTEE);
    assert.equal(listedCommitteeName("Commerce", committees), "Commerce");
    assert.equal(listedCommitteeName("health policy", undefined), "health policy");
  });
});

describe("remainingPageRanges", () => {
  it("covers the rows after the first page, the last one short", () => {
    assert.deepEqual(remainingPageRanges(2500, 1000), [
      { from: 1000, to: 1999 },
      { from: 2000, to: 2499 },
    ]);
  });

  it("follows the server's cap, whatever it is", () => {
    assert.deepEqual(remainingPageRanges(1200, 500), [
      { from: 500, to: 999 },
      { from: 1000, to: 1199 },
    ]);
  });

  it("has nothing more when the first page held them all", () => {
    assert.deepEqual(remainingPageRanges(1000, 1000), []);
    assert.deepEqual(remainingPageRanges(12, 12), []);
    assert.deepEqual(remainingPageRanges(0, 0), []);
  });
});

describe("groupByCommittee", () => {
  const bill = (id: string, committeeName: string | null, lastActionAt: string | null) => ({
    id,
    committeeName,
    lastActionAt,
  });

  it("heads one group per committee in the given order, no committee last", () => {
    const groups = groupByCommittee([
      bill("1", null, "2026-03-01"),
      bill("2", "Agriculture", "2026-02-01"),
      bill("3", "Health Policy", "2026-01-01"),
    ]);
    assert.deepEqual(
      groups.map((g) => [g.key, g.name, g.bills.map((b) => b.id)]),
      [
        ["agriculture", "Agriculture", ["2"]],
        ["health policy", "Health Policy", ["3"]],
        ["", null, ["1"]],
      ]
    );
  });

  it("merges case variants into one heading, newest first across both", () => {
    // The database sorts one variant's bills, then the other's.
    const [group] = groupByCommittee([
      bill("a1", "Transportation and Infrastructure", "2026-05-01"),
      bill("a2", "Transportation and Infrastructure", "2026-01-01"),
      bill("a3", "Transportation and Infrastructure", "2025-12-01"),
      bill("b1", "Transportation And Infrastructure", "2026-03-01"),
      bill("b2", "Transportation And Infrastructure", null),
    ]);
    assert.equal(group.name, "Transportation and Infrastructure");
    assert.deepEqual(group.bills.map((b) => b.id), ["a1", "b1", "a2", "a3", "b2"]);
  });

  it("keeps the database's order inside a committee with one spelling", () => {
    const [group] = groupByCommittee([
      bill("1", "Rules", "2026-01-01"),
      bill("2", "Rules", "2026-01-01"),
      bill("3", "Rules", null),
    ]);
    assert.deepEqual(group.bills.map((b) => b.id), ["1", "2", "3"]);
  });
});

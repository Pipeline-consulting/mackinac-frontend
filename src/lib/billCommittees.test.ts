import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_COMMITTEE,
  committeeMatch,
  firstSpelling,
  groupByCommittee,
  listedCommitteeName,
  listedCommittees,
  parseCommitteeParam,
  remainingPageRanges,
} from "./billCommittees.ts";

describe("parseCommitteeParam", () => {
  it("reads a name, and a missing or blank param as all", () => {
    assert.equal(parseCommitteeParam("Health Policy"), "Health Policy");
    assert.equal(parseCommitteeParam(null), "all");
    assert.equal(parseCommitteeParam("  "), "all");
  });

  it("keeps spaces, since the filter matches the name as stored", () => {
    assert.equal(parseCommitteeParam("Health Policy "), "Health Policy ");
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
  it("counts capitalization-only variants as one committee, named as the database sorts first", () => {
    const names = [
      "Transportation And Infrastructure",
      "Transportation And Infrastructure",
      "Transportation and Infrastructure",
      "Health Policy",
      "Agriculture",
    ];
    assert.deepEqual(listedCommittees(names), [
      { name: "Agriculture", bills: 1 },
      { name: "Health Policy", bills: 1 },
      { name: "Transportation and Infrastructure", bills: 3 },
    ]);
  });

  it("names a committee the same way whatever order the bills come in", () => {
    const a = listedCommittees(["Energy And Environment", "Energy and Environment"]);
    const b = listedCommittees(["Energy and Environment", "Energy And Environment"]);
    assert.deepEqual(a, b);
    assert.deepEqual(a, [{ name: "Energy and Environment", bills: 2 }]);
  });

  it("keeps case variants of a name with a `*` apart, as its filter matches it exactly", () => {
    assert.deepEqual(listedCommittees(["Finance * A bill", "FINANCE * A BILL"]).map((c) => c.bills), [1, 1]);
    assert.equal(listedCommitteeName("finance * a bill", [{ name: "Finance * A bill", bills: 1 }]), "finance * a bill");
  });

  it("leaves out blank names and sorts A–Z ignoring case", () => {
    assert.deepEqual(
      listedCommittees(["  ", "rules", "Appropriations", "The Whole"]).map((c) => c.name),
      ["Appropriations", "rules", "The Whole"]
    );
  });
});

describe("firstSpelling", () => {
  it("puts lowercase first, as the database's ICU collation does", () => {
    assert.equal(
      firstSpelling(["Transportation And Infrastructure", "Transportation and Infrastructure"]),
      "Transportation and Infrastructure"
    );
    assert.equal(firstSpelling(["RULES", "Rules", "rules"]), "rules");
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
  const bill = (id: string, committeeName: string | null) => ({ id, committeeName });

  it("heads one group per committee in the given order, no committee last", () => {
    const groups = groupByCommittee([
      bill("1", null),
      bill("2", "Agriculture"),
      bill("3", "Health Policy"),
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

  it("puts case variants under one heading, in the database's order", () => {
    // The database sends one spelling's bills, then the other's.
    const [group] = groupByCommittee([
      bill("a1", "Transportation and Infrastructure"),
      bill("a2", "Transportation and Infrastructure"),
      bill("b1", "Transportation And Infrastructure"),
    ]);
    assert.equal(group.name, "Transportation and Infrastructure");
    assert.deepEqual(group.bills.map((b) => b.id), ["a1", "a2", "b1"]);
  });

  it("only adds below as more pages load: the heading and earlier bills stay", () => {
    const page1 = [bill("a1", "Transportation and Infrastructure"), bill("a2", "Transportation and Infrastructure")];
    const page2 = [bill("b1", "Transportation And Infrastructure"), bill("c1", "Veterans")];
    const before = groupByCommittee(page1);
    const after = groupByCommittee([...page1, ...page2]);
    assert.equal(after[0].name, before[0].name);
    assert.deepEqual(after[0].bills.slice(0, 2), before[0].bills);
    assert.deepEqual(after.map((g) => g.name), ["Transportation and Infrastructure", "Veterans"]);
  });
});

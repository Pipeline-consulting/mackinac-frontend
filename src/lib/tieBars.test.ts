import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billKey,
  buildTieBarPackages,
  normalizeBillNumber,
  parseTieBarRefs,
  unresolvedTieBarKeys,
  type TieBarBillRow,
} from "./tieBars.ts";

const row = (id: string, billType: string, billNumber: string, tail?: string): TieBarBillRow => ({
  id,
  billType,
  billNumber,
  title: tail === undefined ? "Some subject; provide for." : `Some subject; provide for. TIE BAR WITH: ${tail}`,
});

const keys = (pkg: { members: { key: string }[] } | undefined) => pkg?.members.map((m) => m.key);

describe("parseTieBarRefs", () => {
  it("reads the bills after TIE BAR WITH and drops the year suffix", () => {
    assert.deepEqual(
      parseTieBarRefs("Income tax; credit. Amends 1967 PA 281. TIE BAR WITH: HB 6062'26, HB 6063'26"),
      [
        { billType: "HB", billNumber: "6062" },
        { billType: "HB", billNumber: "6063" },
      ]
    );
  });

  it("strips zero padding, keeps joint-resolution letters, and de-duplicates", () => {
    assert.deepEqual(parseTieBarRefs("X. TIE BAR WITH: SB 0012'25, HJR AA'26, SB 12'25, HR 0002'25"), [
      { billType: "SB", billNumber: "12" },
      { billType: "HJR", billNumber: "AA" },
      { billType: "HR", billNumber: "2" },
    ]);
  });

  it("ignores bill numbers mentioned before the clause and titles without one", () => {
    assert.deepEqual(parseTieBarRefs("Amends sec. 3 of HB 4001; provide for."), []);
    assert.deepEqual(parseTieBarRefs(null), []);
    assert.deepEqual(parseTieBarRefs("Mentions HB 4001. TIE BAR WITH: SB 8'25"), [
      { billType: "SB", billNumber: "8" },
    ]);
  });

  it("accepts the clause without a colon or year", () => {
    assert.deepEqual(parseTieBarRefs("X. tie bar with HB 4027"), [{ billType: "HB", billNumber: "4027" }]);
  });
});

describe("normalizeBillNumber / billKey", () => {
  it("matches how bills store numbers", () => {
    assert.equal(normalizeBillNumber("0002"), "2");
    assert.equal(normalizeBillNumber("4001"), "4001");
    assert.equal(normalizeBillNumber("aa"), "AA");
    assert.equal(billKey("sb", "0012"), "SB 12");
  });
});

describe("buildTieBarPackages", () => {
  it("groups HB 6061-6065 into one package, the same for every member", () => {
    const rows = ["6061", "6062", "6063", "6064", "6065"].map((n, i, all) =>
      row(`id-${n}`, "HB", n, all.filter((m) => m !== n).map((m) => `HB ${m}'26`).join(", "))
    );
    const packages = buildTieBarPackages(rows);
    const expected = ["HB 6061", "HB 6062", "HB 6063", "HB 6064", "HB 6065"];
    for (const n of ["6061", "6062", "6063", "6064", "6065"]) {
      assert.deepEqual(keys(packages.get(`id-${n}`)), expected);
    }
    assert.equal(packages.get("id-6061"), packages.get("id-6065"), "one shared package object");
  });

  it("joins one-way links: a bill named by another is in its package even if it names nobody", () => {
    const rows = [row("a", "HB", "4034", "HB 4033'25")];
    const packages = buildTieBarPackages(rows, new Map([["HB 4033", "b"]]));
    assert.deepEqual(keys(packages.get("a")), ["HB 4033", "HB 4034"]);
    assert.deepEqual(keys(packages.get("b")), ["HB 4033", "HB 4034"]);
  });

  it("follows chains across titles (A names B, C names B)", () => {
    const rows = [row("a", "HB", "4001", "HB 4053'25"), row("c", "HB", "4052", "HB 4053'25")];
    const packages = buildTieBarPackages(rows, new Map([["HB 4053", "b"]]));
    assert.deepEqual(keys(packages.get("c")), ["HB 4001", "HB 4052", "HB 4053"]);
  });

  it("keeps bills that are not in the tracker as members without an id", () => {
    const packages = buildTieBarPackages([row("a", "HB", "4120", "HR 0002'25")]);
    const pkg = packages.get("a")!;
    assert.deepEqual(pkg.members.map((m) => [m.key, m.id]), [
      ["HB 4120", "a"],
      ["HR 2", null],
    ]);
  });

  it("orders across chambers and joint-resolution letters", () => {
    const rows = [row("s", "SB", "8", "HB 4002'25, SJR AA'26, SJR Z'26")];
    assert.deepEqual(keys(buildTieBarPackages(rows).get("s")), ["HB 4002", "SB 8", "SJR Z", "SJR AA"]);
  });

  it("ignores a title that names itself and bills with no clause", () => {
    const packages = buildTieBarPackages([row("a", "HB", "4001", "HB 4001'25"), row("b", "HB", "4002")]);
    assert.equal(packages.size, 0);
  });
});

describe("unresolvedTieBarKeys", () => {
  it("lists named bills that are not among the rows, once each", () => {
    const rows = [row("a", "HB", "4034", "HB 4033'25, SB 8'25"), row("b", "SB", "8", "HB 4033'25")];
    assert.deepEqual(unresolvedTieBarKeys(rows), [{ billType: "HB", billNumber: "4033" }]);
  });
});

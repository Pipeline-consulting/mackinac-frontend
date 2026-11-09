import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BILL_SUGGESTION_LIMIT,
  mergeSuggestions,
  planBillSuggestions,
  type BillSuggestion,
} from "./billSuggestions.ts";

function bill(id: string): BillSuggestion {
  return { id, bill_type: "SB", bill_number: id, legislative_cycle: "2025-2026", title: null, description: null };
}

describe("planBillSuggestions", () => {
  it("puts the bill first, then longer numbers that start with it", () => {
    assert.deepEqual(planBillSuggestions("SB 1"), [
      { kind: "number", billType: "SB", pattern: "1", exact: true },
      { kind: "number", billType: "SB", pattern: "1_", exact: false },
      { kind: "number", billType: "SB", pattern: "1__", exact: false },
      { kind: "number", billType: "SB", pattern: "1___", exact: false },
      { kind: "number", billType: "SB", pattern: "1____", exact: false },
    ]);
  });

  it("reads a bill number the way the feed does", () => {
    assert.deepEqual(planBillSuggestions("hb0040")[0], {
      kind: "number",
      billType: "HB",
      pattern: "40",
      exact: true,
    });
    // A bare number is any bill type, then bills that mention it.
    assert.deepEqual(planBillSuggestions("4001"), [
      { kind: "number", billType: null, pattern: "4001", exact: true },
      { kind: "number", billType: null, pattern: "4001_", exact: false },
      { kind: "keyword", query: "4001" },
    ]);
    // A lettered number is a whole number, never the start of a longer one.
    assert.deepEqual(planBillSuggestions("HB 4A"), [
      { kind: "number", billType: "HB", pattern: "4A", exact: true },
    ]);
  });

  it("lists a bill type alone from its lowest number", () => {
    const tiers = planBillSuggestions("sb");
    assert.deepEqual(tiers[0], { kind: "number", billType: "SB", pattern: "_", exact: false });
    assert.equal(tiers.length, 5);
    assert.equal(planBillSuggestions("HJR")[0].kind, "number");
  });

  it("ranks title matches before the wider keyword match", () => {
    assert.deepEqual(planBillSuggestions("  minimum   wage "), [
      { kind: "title", terms: ["minimum", "wage"] },
      { kind: "keyword", query: "minimum wage" },
    ]);
  });

  it("keeps sponsor initials a sponsor search", () => {
    assert.deepEqual(planBillSuggestions("R. Miller"), [
      { kind: "sponsor", initial: "R", lastName: "Miller" },
    ]);
  });

  it("suggests nothing for empty text or a single letter", () => {
    assert.deepEqual(planBillSuggestions(""), []);
    assert.deepEqual(planBillSuggestions("   "), []);
    assert.deepEqual(planBillSuggestions(undefined), []);
    assert.deepEqual(planBillSuggestions("w"), []);
  });

  it("leaves one-letter words out of a longer query, but keeps digits", () => {
    assert.deepEqual(planBillSuggestions("tax s")[0], { kind: "title", terms: ["tax"] });
    assert.deepEqual(planBillSuggestions("tax s")[1], { kind: "keyword", query: "tax" });
    assert.deepEqual(planBillSuggestions("section 2")[0], { kind: "title", terms: ["section", "2"] });
  });
});

describe("mergeSuggestions", () => {
  it("keeps tier order, lists each bill once, and stops at the limit", () => {
    const merged = mergeSuggestions([[bill("1"), bill("2")], [bill("2"), bill("3")]]);
    assert.deepEqual(merged.map((b) => b.id), ["1", "2", "3"]);
    const many = Array.from({ length: 15 }, (_, i) => bill(String(i)));
    assert.equal(mergeSuggestions([many]).length, BILL_SUGGESTION_LIMIT);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  keywordOrGroup,
  keywordSearchFilter,
  keywordTerms,
  parseBillSearch,
} from "./billSearch.ts";

const LICENSING = keywordOrGroup("licensing");
const OCCUPATIONS = keywordOrGroup("occupations");

function orGroups(filter: string): string[] {
  const inner = filter.slice("and(".length, -1);
  return inner.split(",or(").map((part, index) => (index === 0 ? part.slice(3, -1) : part.slice(0, -1)));
}

describe("parseBillSearch", () => {
  it("reads a bill type on its own as that type", () => {
    assert.deepEqual(parseBillSearch("sb"), { kind: "bill_type", billType: "SB" });
    assert.deepEqual(parseBillSearch(" HJR "), { kind: "bill_type", billType: "HJR" });
    // A type with a number is still that bill.
    assert.equal(parseBillSearch("SB 4")?.kind, "exact_bill");
  });

  it("keeps bill numbers and sponsor initials off the keyword path", () => {
    assert.deepEqual(parseBillSearch("SB 40"), {
      kind: "exact_bill",
      billType: "SB",
      billNumber: "40",
    });
    assert.deepEqual(parseBillSearch("sb40"), {
      kind: "exact_bill",
      billType: "SB",
      billNumber: "40",
    });
    assert.deepEqual(parseBillSearch("40"), {
      kind: "bill_number",
      billNumber: "40",
    });
    assert.deepEqual(parseBillSearch("R. Miller"), {
      kind: "sponsor_initial",
      initial: "R",
      lastName: "Miller",
    });
    assert.deepEqual(parseBillSearch("T Miller"), {
      kind: "sponsor_initial",
      initial: "T",
      lastName: "Miller",
    });
  });

  it("treats several words as one keyword query", () => {
    assert.deepEqual(parseBillSearch("licensing occupations"), {
      kind: "keyword",
      query: "licensing occupations",
    });
    assert.deepEqual(parseBillSearch("  occupations   licensing  "), {
      kind: "keyword",
      query: "occupations   licensing",
    });
  });
});

describe("keywordSearchFilter", () => {
  it("leaves a single word as the five-column group", () => {
    assert.deepEqual(keywordTerms("licensing"), ["licensing"]);
    assert.equal(
      keywordSearchFilter("licensing"),
      [
        "title.ilike.%licensing%",
        "description.ilike.%licensing%",
        "sponsor.ilike.%licensing%",
        "bill_number.ilike.%licensing%",
        "source_id.ilike.%licensing%",
      ].join(",")
    );
    assert.equal(keywordSearchFilter("licensing"), LICENSING);
  });

  it("ANDs every word and ignores word order and extra spaces", () => {
    const forward = keywordSearchFilter("licensing occupations");
    const backward = keywordSearchFilter("occupations licensing");
    const spaced = keywordSearchFilter("  licensing    occupations  ");

    assert.equal(forward, `and(or(${LICENSING}),or(${OCCUPATIONS}))`);
    assert.deepEqual(orGroups(forward).sort(), orGroups(backward).sort());
    assert.deepEqual(orGroups(spaced).sort(), orGroups(forward).sort());
    assert.deepEqual(keywordTerms("  licensing    occupations  "), [
      "licensing",
      "occupations",
    ]);
  });

  it("requires a third word as well", () => {
    const filter = keywordSearchFilter("licensing occupations teacher");
    assert.deepEqual(orGroups(filter).sort(), [
      keywordOrGroup("licensing"),
      keywordOrGroup("occupations"),
      keywordOrGroup("teacher"),
    ].sort());
  });

  it("quotes a word that would break the or() parser", () => {
    const filter = keywordOrGroup("sec.");
    assert.match(filter, /title\.ilike\."%sec\.%"/);
    assert.equal(keywordSearchFilter("sec."), filter);
  });

  it("escapes ILIKE wildcards in a word", () => {
    assert.match(keywordOrGroup("100%"), /title\.ilike\.%100\\%%/);
  });
});

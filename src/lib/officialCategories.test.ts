import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  collectOfficialCategories,
  filterOfficialCategories,
  sortOfficialCategories,
  toSearchableCategories,
} from "./officialCategories.ts";

describe("collectOfficialCategories", () => {
  it("lists every category once, alphabetically, across bills", () => {
    assert.deepEqual(
      collectOfficialCategories([
        { impact_areas: ["Courts: juries", "Animals: dogs"] },
        { impact_areas: ["Courts: juries", "Taxation: income"] },
        { impact_areas: null },
        { impact_areas: ["", "  "] },
      ]),
      ["Animals: dogs", "Courts: juries", "Taxation: income"]
    );
  });

  it("keeps a value exactly as stored, so the feed's exact match still finds its bills", () => {
    assert.deepEqual(collectOfficialCategories([{ impact_areas: [" Taxation: income "] }]), [
      " Taxation: income ",
    ]);
  });

  it("sorts without regard to case", () => {
    assert.deepEqual(collectOfficialCategories([{ impact_areas: ["crimes: animals", "Corrections: parole"] }]), [
      "Corrections: parole",
      "crimes: animals",
    ]);
  });
});

describe("sortOfficialCategories", () => {
  it("orders the database's list the same way and drops blanks", () => {
    assert.deepEqual(sortOfficialCategories(["crimes: animals", "", "Corrections: parole"]), [
      "Corrections: parole",
      "crimes: animals",
    ]);
  });
});

describe("filterOfficialCategories", () => {
  const categories = toSearchableCategories([
    "Animals: courts, juries",
    "Communications, Local government, Records, State",
    "Corrections: parole",
    "Counties: ordinances",
    "Courts: judges",
    "Courts: juries",
    "Crimes: animals",
    "Animals: dogs",
  ]);
  const filter = (query: string) => filterOfficialCategories(categories, query);

  it("returns the whole list when nothing is typed", () => {
    assert.equal(filter("  ").length, categories.length);
  });

  it("matches the start of each word, in any order", () => {
    assert.deepEqual(filter("jur"), ["Animals: courts, juries", "Courts: juries"]);
    assert.deepEqual(filter("JURIES courts"), ["Animals: courts, juries", "Courts: juries"]);
  });

  it("does not match inside a word", () => {
    assert.deepEqual(filter("ord"), ["Counties: ordinances"]);
    assert.deepEqual(filter("cj"), []);
  });

  it("ignores punctuation in what is typed", () => {
    assert.deepEqual(filter("courts: ju"), ["Courts: judges", "Courts: juries", "Animals: courts, juries"]);
  });

  it("puts names that start with the typed words first, each word a prefix", () => {
    assert.deepEqual(filter("court jur"), ["Courts: juries", "Animals: courts, juries"]);
    assert.deepEqual(filter("animals"), ["Animals: courts, juries", "Animals: dogs", "Crimes: animals"]);
  });

  it("ignores accents and extra spaces", () => {
    assert.deepEqual(
      filterOfficialCategories(toSearchableCategories(["Énergie: tarifs"]), "  energie   tar "),
      ["Énergie: tarifs"]
    );
  });
});

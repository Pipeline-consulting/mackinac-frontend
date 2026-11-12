import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { byName, filterByWordStart, toSearchable } from "./wordSearch.ts";

describe("byName", () => {
  it("sorts alphabetically, ignoring case", () => {
    assert.deepEqual(["crimes", "Corrections", "alicia"].sort(byName), ["alicia", "Corrections", "crimes"]);
  });
});

describe("filterByWordStart", () => {
  const names = toSearchable([
    "Animals: courts, juries",
    "Communications, Local government, Records, State",
    "Corrections: parole",
    "Counties: ordinances",
    "Courts: judges",
    "Courts: juries",
    "Crimes: animals",
    "Animals: dogs",
  ]);
  const filter = (query: string) => filterByWordStart(names, query);

  it("returns the whole list when nothing is typed", () => {
    assert.equal(filter("  ").length, names.length);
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

  it("finds a lawmaker by any part of the name", () => {
    const sponsors = toSearchable(["Joseph N. Bellino Jr.", "Luke Meerman", "Alicia St. Germaine"]);
    assert.deepEqual(filterByWordStart(sponsors, "meer"), ["Luke Meerman"]);
    assert.deepEqual(filterByWordStart(sponsors, "st germ"), ["Alicia St. Germaine"]);
    assert.deepEqual(filterByWordStart(sponsors, "bellino jr"), ["Joseph N. Bellino Jr."]);
  });

  it("finds names with letters that have no plain form, and other scripts", () => {
    const names = toSearchable(["Łukasz Nowak", "Søren Ørsted", "Straße Weiß", "Иван Петров"]);
    assert.deepEqual(filterByWordStart(names, "luk"), ["Łukasz Nowak"]);
    assert.deepEqual(filterByWordStart(names, "soren or"), ["Søren Ørsted"]);
    assert.deepEqual(filterByWordStart(names, "strasse"), ["Straße Weiß"]);
    assert.deepEqual(filterByWordStart(names, "петр"), ["Иван Петров"]);
  });

  it("folds ð, ħ and ŧ, and keeps a script's vowel signs inside the word", () => {
    const names = toSearchable(["Ðorđe Balašević", "Ħal Far", "Ŧomas Example", "हिंदी लेखक"]);
    assert.deepEqual(filterByWordStart(names, "dor"), ["Ðorđe Balašević"]);
    assert.deepEqual(filterByWordStart(names, "hal"), ["Ħal Far"]);
    assert.deepEqual(filterByWordStart(names, "tom"), ["Ŧomas Example"]);
    assert.deepEqual(filterByWordStart(names, "हिंदी"), ["हिंदी लेखक"]);
  });

  it("ignores accents and extra spaces", () => {
    assert.deepEqual(
      filterByWordStart(toSearchable(["Énergie: tarifs"]), "  energie   tar "),
      ["Énergie: tarifs"]
    );
  });
});

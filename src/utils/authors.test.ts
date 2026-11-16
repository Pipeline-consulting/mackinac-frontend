import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { authorNames, firstAuthorNames, isRealAuthor } from "./authors.ts";

describe("isRealAuthor", () => {
  it("takes a name", () => {
    assert.equal(isRealAuthor("Skorup, Jarrett"), true);
    assert.equal(isRealAuthor(" Kelly Cobb "), true);
  });

  it("rejects missing-value words in any case, as the backend does", () => {
    for (const missing of ["nan", "NaN", " NAN ", "none", "None", "null", "N/A", "n/a", "NA", "", "   "]) {
      assert.equal(isRealAuthor(missing), false, JSON.stringify(missing));
    }
  });

  it("rejects anything that is not text", () => {
    for (const value of [Number.NaN, 0, null, undefined, {}, ["Skorup"]]) {
      assert.equal(isRealAuthor(value), false, String(value));
    }
  });
});

describe("authorNames", () => {
  it("reads one author per list item or per semicolon, each kept whole", () => {
    assert.deepEqual(authorNames("Skorup, Jarrett"), ["Skorup, Jarrett"]);
    assert.deepEqual(authorNames("Skorup,Jarrett"), ["Skorup, Jarrett"]);
    assert.deepEqual(authorNames("Jarrett Skorup;Kelly Cobb"), ["Jarrett Skorup", "Kelly Cobb"]);
    assert.deepEqual(authorNames(["Jarrett Skorup", " Kelly Cobb "]), ["Jarrett Skorup", "Kelly Cobb"]);
  });

  it("drops a missing author from a semicolon list, as from a list", () => {
    assert.deepEqual(authorNames("Jarrett Skorup; nan"), ["Jarrett Skorup"]);
    assert.deepEqual(authorNames("nan; Kelly Cobb"), ["Kelly Cobb"]);
    assert.deepEqual(authorNames("Na, Kim; N/A"), ["Na, Kim"]);
    assert.deepEqual(authorNames("nan; NA; "), []);
  });

  it("is empty for an unknown author, never \"nan\"", () => {
    for (const missing of ["nan", ["nan"], ["", "NaN"], "N/A", " none ", null, undefined, Number.NaN, [], {}]) {
      assert.deepEqual(authorNames(missing), [], JSON.stringify(missing));
    }
  });

  it("decides on the whole value, so a name part that looks like a missing word stays", () => {
    // "Na" is a surname; the backend keeps "Na, Kim" whole, and so does the byline.
    assert.deepEqual(authorNames("Na, Kim"), ["Na, Kim"]);
    assert.deepEqual(authorNames("None, Paul"), ["None, Paul"]);
  });

  it("does not split an entity's semicolon", () => {
    assert.deepEqual(authorNames("O&#8217;Brien, Pat"), ["O&#8217;Brien, Pat"]);
    assert.deepEqual(authorNames("Smith &amp; Jones; Lee"), ["Smith &amp; Jones", "Lee"]);
  });

  it("drops a missing item from a list, where each item is a whole value", () => {
    assert.deepEqual(authorNames(["nan", "Kelly Cobb", null, 7]), ["Kelly Cobb"]);
  });

  it("reads the same for a list item and a string, and a second pass changes nothing", () => {
    for (const value of ["Skorup, Jarrett", "Na, Kim", "A; B", "Jarrett Skorup; nan", "O&#8217;Brien, Pat", ["Jarrett Skorup", "nan"]]) {
      const once = authorNames(value);
      assert.deepEqual(authorNames(once), once, JSON.stringify(value));
    }
    assert.equal(authorNames(["Skorup, Jarrett"]).join(", "), authorNames("Skorup, Jarrett").join(", "));
  });
});

describe("authorNames, review cases", () => {
  it("drops pandas's empty \"nan\" part inside a name, and a name that is only that", () => {
    assert.deepEqual(authorNames("Jarrett Skorup, nan"), ["Jarrett Skorup"]);
    assert.deepEqual(authorNames("nan,"), []);
    assert.deepEqual(authorNames(" nan , "), []);
    assert.deepEqual(authorNames("N/A,"), []);
    // Capitalized parts are names.
    assert.deepEqual(authorNames("Nan, Li"), ["Nan, Li"]);
    assert.deepEqual(authorNames("Na, Kim"), ["Na, Kim"]);
  });

  it("splits at a semicolon after a one-letter run such as AT&T", () => {
    assert.deepEqual(authorNames("AT&T; nan"), ["AT&T"]);
    assert.deepEqual(authorNames("AT&T; Kelly Cobb"), ["AT&T", "Kelly Cobb"]);
    // Real entities still stay whole.
    assert.deepEqual(authorNames("O&#8217;Brien, Pat; Smith &amp; Jones"), ["O&#8217;Brien, Pat", "Smith &amp; Jones"]);
    assert.deepEqual(authorNames("A&#x2019;B"), ["A&#x2019;B"]);
  });
});

describe("firstAuthorNames", () => {
  it("takes the first field with a real author, so a top-level placeholder cannot hide one", () => {
    assert.deepEqual(firstAuthorNames("N/A", "Jarrett Skorup"), ["Jarrett Skorup"]);
    assert.deepEqual(firstAuthorNames("Kelly Cobb", "Jarrett Skorup"), ["Kelly Cobb"]);
    assert.deepEqual(firstAuthorNames("nan", undefined), []);
  });
});

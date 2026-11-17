import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { authorNames, firstAuthorNames, isMissingValue, isRealAuthor } from "./authors.ts";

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

describe("isMissingValue", () => {
  it("is true for blank text and missing-value words only", () => {
    for (const missing of ["", "  ", "nan", "NaN", "None", "null", "N/A", "na"]) {
      assert.equal(isMissingValue(missing), true, JSON.stringify(missing));
    }
    for (const real of ["<p>Body</p>", "Nancy", "nan text"]) {
      assert.equal(isMissingValue(real), false, real);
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

  it("reads entities as they display, so an entity's semicolon never splits", () => {
    assert.deepEqual(authorNames("O&#8217;Brien, Pat"), ["O\u2019Brien, Pat"]);
    assert.deepEqual(authorNames("Smith &amp; Jones; Lee"), ["Smith & Jones", "Lee"]);
  });

  it("drops a missing item from a list, where each item is a whole value", () => {
    assert.deepEqual(authorNames(["nan", "Kelly Cobb", null, 7]), ["Kelly Cobb"]);
  });

  it("reads the same for a list item and a string, and a second pass changes nothing", () => {
    for (const value of ["Skorup, Jarrett", "Na, Kim", "A; B", "Jarrett Skorup; nan", "O&#8217;Brien, Pat", "AT&T; nan", ["Jarrett Skorup", "nan"]]) {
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
    assert.deepEqual(authorNames("O&#8217;Brien, Pat; Smith &amp; Jones"), ["O\u2019Brien, Pat", "Smith & Jones"]);
    assert.deepEqual(authorNames("A&#x2019;B"), ["A\u2019B"]);
  });

  it("splits a list the same whether its ampersand is encoded or not", () => {
    assert.deepEqual(authorNames("Barnes&amp;Noble; nan"), ["Barnes&Noble"]);
    assert.deepEqual(authorNames("Barnes&Noble; nan"), ["Barnes&Noble"]);
    assert.deepEqual(authorNames("Barnes&Noble; Kelly Cobb"), ["Barnes&Noble", "Kelly Cobb"]);
  });

  it("checks an author after decoding, so an encoded or wrapped placeholder is no author", () => {
    for (const missing of ["n&#97;n", "N&#47;A", "&nbsp;", "&#160;", "<span></span>", "<b>nan</b>", "nan&nbsp;"]) {
      assert.deepEqual(authorNames(missing), [], JSON.stringify(missing));
    }
    assert.deepEqual(authorNames('Kelly Cobb<img src=x onerror="alert(1)">'), ["Kelly Cobb"]);
  });
});

describe("firstAuthorNames", () => {
  it("takes the first field with a real author, so a top-level placeholder cannot hide one", () => {
    assert.deepEqual(firstAuthorNames("N/A", "Jarrett Skorup"), ["Jarrett Skorup"]);
    assert.deepEqual(firstAuthorNames("Kelly Cobb", "Jarrett Skorup"), ["Kelly Cobb"]);
    assert.deepEqual(firstAuthorNames("nan", undefined), []);
  });

  it("decodes before choosing, so an encoded placeholder cannot hide a real author", () => {
    assert.deepEqual(firstAuthorNames("N&#47;A", "Jarrett Skorup"), ["Jarrett Skorup"]);
    assert.deepEqual(firstAuthorNames("n&#97;n", ["Kelly Cobb"]), ["Kelly Cobb"]);
    assert.deepEqual(firstAuthorNames("&nbsp;", "Jarrett Skorup; nan"), ["Jarrett Skorup"]);
  });
});

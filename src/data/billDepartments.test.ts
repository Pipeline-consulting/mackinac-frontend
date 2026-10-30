import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEPARTMENT_OPTIONS,
  formatDepartmentParam,
  isUnsetFieldValue,
  normalizeDepartments,
  parseDepartmentParam,
  sameFieldValue,
} from "./bills.ts";

describe("normalizeDepartments", () => {
  it("puts departments in taxonomy order, not the order they were picked", () => {
    assert.deepEqual(normalizeDepartments(["fiscal", "education", "labor"]), [
      "education",
      "labor",
      "fiscal",
    ]);
  });

  it("drops repeats and slugs outside the nine", () => {
    assert.deepEqual(normalizeDepartments(["labor", "labor", "bogus", "all"]), ["labor"]);
  });

  it("reads a missing or empty column as no departments", () => {
    assert.deepEqual(normalizeDepartments(null), []);
    assert.deepEqual(normalizeDepartments(undefined), []);
    assert.deepEqual(normalizeDepartments([]), []);
  });

  it("keeps fundamentals as a normal value that combines with others", () => {
    assert.deepEqual(normalizeDepartments(["fundamentals", "fiscal"]), ["fiscal", "fundamentals"]);
  });

  it("keeps all nine when all are picked", () => {
    const all = DEPARTMENT_OPTIONS.map((option) => option.value);
    assert.deepEqual(normalizeDepartments([...all].reverse()), all);
  });
});

describe("department URL param", () => {
  it("still reads a single slug from an old link or saved view", () => {
    assert.deepEqual(parseDepartmentParam("labor"), ["labor"]);
  });

  it("reads a comma-separated list", () => {
    assert.deepEqual(parseDepartmentParam("fiscal,labor"), ["labor", "fiscal"]);
  });

  it("reads absent, all and unknown values as no filter", () => {
    assert.deepEqual(parseDepartmentParam(null), []);
    assert.deepEqual(parseDepartmentParam("all"), []);
    assert.deepEqual(parseDepartmentParam("bogus"), []);
    assert.deepEqual(parseDepartmentParam(""), []);
  });

  it("keeps the known slugs when some are unknown", () => {
    assert.deepEqual(parseDepartmentParam("bogus,labor,"), ["labor"]);
  });

  it("writes the same string for the same departments in any order", () => {
    assert.equal(formatDepartmentParam(["fiscal", "labor"]), "labor,fiscal");
    assert.equal(formatDepartmentParam(["labor", "fiscal"]), "labor,fiscal");
    assert.equal(formatDepartmentParam([]), "");
  });
});

describe("apply-to-package values", () => {
  it("treats null and an empty list as unset", () => {
    assert.equal(isUnsetFieldValue(null), true);
    assert.equal(isUnsetFieldValue([]), true);
    assert.equal(isUnsetFieldValue("labor"), false);
    assert.equal(isUnsetFieldValue(["labor"]), false);
  });

  it("compares department lists as sets", () => {
    assert.equal(sameFieldValue(["labor", "fiscal"], ["fiscal", "labor"]), true);
    assert.equal(sameFieldValue(["labor"], ["labor", "fiscal"]), false);
    assert.equal(sameFieldValue(["labor"], ["fiscal"]), false);
  });

  it("treats null and an empty list as the same unset value", () => {
    assert.equal(sameFieldValue(null, []), true);
    assert.equal(sameFieldValue([], []), true);
    assert.equal(sameFieldValue(null, ["labor"]), false);
  });

  it("still compares positions and priorities as plain values", () => {
    assert.equal(sameFieldValue("support", "support"), true);
    assert.equal(sameFieldValue("support", "oppose"), false);
    assert.equal(sameFieldValue("support", null), false);
    assert.equal(sameFieldValue(null, null), true);
  });
});

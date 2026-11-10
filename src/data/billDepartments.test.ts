import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEPARTMENT_OPTIONS,
  departmentSlugFor,
  formatDepartmentParam,
  humanizeDepartmentSlug,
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

  it("drops repeats, the old all, and anything that is not a slug", () => {
    assert.deepEqual(normalizeDepartments(["labor", "labor", "all", "Not A Slug", ""]), ["labor"]);
  });

  it("keeps a department added later, after the seeded nine (PIP-1523)", () => {
    assert.deepEqual(normalizeDepartments(["housing", "fiscal", "education"]), [
      "education",
      "fiscal",
      "housing",
    ]);
  });

  it("follows the admin's order when given it", () => {
    const order = new Map([
      ["housing", 0],
      ["labor", 1],
      ["education", 2],
    ]);
    assert.deepEqual(normalizeDepartments(["education", "labor", "housing"], order), [
      "housing",
      "labor",
      "education",
    ]);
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

  it("reads absent, all and malformed values as no filter", () => {
    assert.deepEqual(parseDepartmentParam(null), []);
    assert.deepEqual(parseDepartmentParam("all"), []);
    assert.deepEqual(parseDepartmentParam("Bogus Value"), []);
    assert.deepEqual(parseDepartmentParam(""), []);
  });

  it("keeps any slug, since an admin can add departments; the feed drops ones it does not know", () => {
    assert.deepEqual(parseDepartmentParam("housing,labor,"), ["labor", "housing"]);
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

describe("new departments (PIP-1523)", () => {
  it("makes a slug from the name", () => {
    assert.equal(departmentSlugFor("Housing", []), "housing");
    assert.equal(departmentSlugFor("  Labor & Workforce ", []), "labor_workforce");
    assert.equal(departmentSlugFor("Energy/Environment", []), "energy_environment");
    assert.equal(departmentSlugFor("Énergie Économie", []), "energie_economie");
  });

  it("never reuses a slug, archived ones included", () => {
    assert.equal(departmentSlugFor("Labor", ["labor"]), "labor_2");
    assert.equal(departmentSlugFor("Labor", ["labor", "labor_2"]), "labor_3");
  });

  it("starts with a letter, as the table requires", () => {
    assert.equal(departmentSlugFor("2026 Budget", []), "dept_2026_budget");
    assert.equal(departmentSlugFor("!!!", []), "dept");
  });

  it("names a slug no list knows yet", () => {
    assert.equal(humanizeDepartmentSlug("energy_environment"), "Energy environment");
  });
});

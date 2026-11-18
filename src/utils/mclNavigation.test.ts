import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MclChapter, MclSectionRef } from "../lib/api.ts";
import {
  isPlainClick,
  mclChapterGroups,
  mclChapterHeading,
  mclNavigationSection,
  mclSectionLabel,
  mclSectionNumber,
} from "./mclNavigation.ts";

const section = (section_number: string, title: string, act: string | null = "Act 431 of 1984"): MclSectionRef => ({
  doc_id: `id-${section_number}`,
  section_number,
  title,
  act,
});

const chapter: MclChapter = {
  chapter: "18",
  description: "NATURAL RESOURCES AND ENVIRONMENTAL PROTECTION",
  count: 5,
  acts: { "Act 431 of 1984": "THE MANAGEMENT AND BUDGET ACT", "Act 1 of 1990": "SMALL ACT" },
  sections: [
    section("18.1101", "Short title."),
    section("18.1364", "Purchases."),
    section("18.1364a", "Repealed."),
    section("18.1501", "Other act section.", "Act 1 of 1990"),
    section("18.1600", "Back to the first act."),
  ],
};

describe("mclNavigationSection", () => {
  it("gives the section number of a Compiled Laws section", () => {
    assert.equal(mclNavigationSection({ source: "Michigan Compiled Laws", metadata: { section_number: "18.1364" } }), "18.1364");
    assert.equal(
      mclNavigationSection({ source: "Unknown", raw_data: { source: "Michigan Compiled Laws", section_number: " 120.24 " } }),
      "120.24"
    );
  });

  it("is null for any other document or a section without a number", () => {
    assert.equal(mclNavigationSection({ source: "Michigan Administrative Code", metadata: { section_number: "R 1.1" } }), null);
    assert.equal(mclNavigationSection({ source: "Michigan Attorney General Opinions", raw_data: { section_number: "1" } }), null);
    assert.equal(mclNavigationSection({ source: "Michigan Compiled Laws", metadata: {} }), null);
    assert.equal(mclNavigationSection(null), null);
  });
});

describe("labels", () => {
  it("names a section and a chapter", () => {
    assert.equal(mclSectionLabel(section("18.1364a", "x"), "18"), "MCL 18.1364a");
    assert.equal(mclSectionLabel(section("Section 712A.1", "x"), "701-713"), "MCL 712A.1");
    assert.equal(mclSectionLabel(section("IV 4", "x"), "1"), "Const. art. IV, § 4");
    assert.equal(mclSectionLabel(section("IX 35a", "x"), "1"), "Const. art. IX, § 35a");
    assert.equal(mclSectionLabel(section("10", "x"), "1"), "Const. Schedule § 10");
  });

  it("reads the Constitution forms only in chapter 1", () => {
    assert.equal(mclSectionLabel(section("10", "x"), "324"), "MCL 10");
    assert.equal(mclSectionLabel(section("10", "x")), "MCL 10");
    assert.equal(mclSectionLabel(section("IV 4", "x"), "18"), "MCL IV 4");
  });

  it("shows the stored number without its leading word in the chapter list", () => {
    assert.equal(mclSectionNumber(section("Section 712A.1", "x")), "712A.1");
    assert.equal(mclSectionNumber(section(" 18.1364a ", "x")), "18.1364a");
    assert.equal(mclSectionNumber(section("IV 4", "x")), "IV 4");
    assert.equal(mclChapterHeading("18", "NATURAL RESOURCES AND ENVIRONMENTAL PROTECTION"), "Chapter 18 · Natural resources and environmental protection");
    assert.equal(mclChapterHeading("81-113", null), "Chapter 81-113");
  });
});

describe("mclChapterGroups", () => {
  it("groups consecutive sections by Act, keeping number order", () => {
    const groups = mclChapterGroups(chapter);
    assert.deepEqual(
      groups.map((group) => [group.act, group.description, group.sections.map((s) => s.section_number)]),
      [
        ["Act 431 of 1984", "THE MANAGEMENT AND BUDGET ACT", ["18.1101", "18.1364", "18.1364a"]],
        ["Act 1 of 1990", "SMALL ACT", ["18.1501"]],
        // An Act whose sections resume later appears again rather than reordering the list.
        ["Act 431 of 1984", "THE MANAGEMENT AND BUDGET ACT", ["18.1600"]],
      ]
    );
  });

  it("filters by number or title, ignoring case", () => {
    assert.deepEqual(mclChapterGroups(chapter, "1364").flatMap((g) => g.sections.map((s) => s.section_number)), ["18.1364", "18.1364a"]);
    assert.deepEqual(mclChapterGroups(chapter, "  REPEALED ").flatMap((g) => g.sections.map((s) => s.section_number)), ["18.1364a"]);
    assert.deepEqual(mclChapterGroups(chapter, "nothing like this"), []);
  });

  it("keeps sections without an Act together, with no description", () => {
    const groups = mclChapterGroups({ ...chapter, sections: [section("1", "One", null), section("2", "Two", null)] });
    assert.deepEqual(groups, [{ act: null, description: null, sections: [section("1", "One", null), section("2", "Two", null)] }]);
  });
});

describe("isPlainClick", () => {
  const click = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, button: 0 };
  it("is true only for a plain left click, so new-tab gestures keep working", () => {
    assert.equal(isPlainClick(click), true);
    assert.equal(isPlainClick({ ...click, metaKey: true }), false);
    assert.equal(isPlainClick({ ...click, ctrlKey: true }), false);
    assert.equal(isPlainClick({ ...click, shiftKey: true }), false);
    assert.equal(isPlainClick({ ...click, button: 1 }), false);
  });
});

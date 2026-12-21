import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  askJackTitle,
  filterSummary,
  libraryDocPage,
  libraryListIds,
  projectPage,
  starterQuestions,
} from "./askJack.ts";

describe("askJack", () => {
  it("lists only the filters that are on", () => {
    assert.equal(
      filterSummary([["Status", "In committee"], ["Priority", null], ["Watched only", false], ["Tag", "tax"]]),
      "Status: In committee; Tag: tax"
    );
    assert.equal(filterSummary([["Search", ""]]), "");
  });

  it("stays inside the length the API accepts", () => {
    assert.equal(filterSummary([["Search", "x".repeat(2000)]]).length, 600);
  });

  it("names a chat after the bill it started on", () => {
    assert.equal(askJackTitle("HB 4177", " What does this bill do? "), "HB 4177: What does this bill do?");
    assert.equal(askJackTitle("HB 4177", "x".repeat(60)), `HB 4177: ${"x".repeat(50)}...`);
  });

  it("offers questions that fit what is on screen", () => {
    const list = { kind: "bill_list" as const, filters: "", total: 0, visible_ids: [] };
    assert.deepEqual(starterQuestions(null), []);
    assert.deepEqual(starterQuestions({ label: "Bill list", item: list }), []);
    assert.equal(
      starterQuestions({
        label: "HB 4177",
        item: { kind: "bill", id: "1", document_id: null, active_tab: "summary" },
      }).length,
      3
    );
  });

  it("names an open Library document, whichever kind of id it has", () => {
    const mongo = "65a1b2c3d4e5f60718293a4b";
    assert.deepEqual(libraryDocPage(mongo, "257.32b Moped defined. (Score: 2.31)"), {
      label: "257.32b Moped defined.",
      item: { kind: "library_doc", id: mongo },
    });
    const uuid = "99bd27a1-9274-4d13-9891-3b8370bd4a32";
    assert.equal(libraryDocPage(uuid, "x".repeat(80))?.label, `${"x".repeat(60)}...`);
    assert.equal(libraryDocPage(uuid, " ")?.label, "this document");
    assert.equal(starterQuestions(libraryDocPage(uuid, "A law")).length, 3);
  });

  it("leaves out documents the API cannot look up", () => {
    // A row without an id gets a random number on the Library page.
    assert.equal(libraryDocPage("0.7261", "A law"), null);
    assert.deepEqual(libraryListIds(["0.7261", "65a1b2c3d4e5f60718293a4b"]), ["65a1b2c3d4e5f60718293a4b"]);
  });

  it("names a project and the document open in it", () => {
    const project = { id: "p1", title: "School aid" };
    assert.deepEqual(projectPage(project, null, null), {
      label: 'the project "School aid"',
      item: { kind: "project", id: "p1", document_id: null, template_id: null },
    });
    const open = projectPage(project, { id: "d1", title: "Draft memo" }, "t1");
    assert.equal(open.label, '"Draft memo" in the project "School aid"');
    assert.deepEqual(open.item, { kind: "project", id: "p1", document_id: "d1", template_id: "t1" });
    assert.ok(starterQuestions(open).includes("Summarize this document"));
    assert.ok(!starterQuestions(projectPage(project, null, null)).includes("Summarize this document"));
  });
});

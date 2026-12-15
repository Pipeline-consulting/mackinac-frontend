import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { askJackTitle, filterSummary, starterQuestions } from "./askJack.ts";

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
});

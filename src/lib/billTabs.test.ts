import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addRecentBill,
  closeBillTab,
  openBillTab,
  parseBillRefs,
  tabAfterClose,
  type BillRef,
} from "./billTabs.ts";

const bill = (id: string, title = `Title ${id}`): BillRef => ({ id, billNumber: `HB ${id}`, title });

describe("billTabs", () => {
  it("opens a new bill as the last tab", () => {
    assert.deepEqual(
      openBillTab([bill("1")], bill("2")).map((tab) => tab.id),
      ["1", "2"]
    );
  });

  it("keeps an open bill in place and returns the same list when nothing changed", () => {
    const tabs = [bill("1"), bill("2")];
    assert.equal(openBillTab(tabs, bill("1")), tabs);
  });

  it("refreshes the label of an open bill without moving it", () => {
    const tabs = openBillTab([bill("1"), bill("2")], bill("1", "New title"));
    assert.deepEqual(tabs.map((tab) => tab.id), ["1", "2"]);
    assert.equal(tabs[0].title, "New title");
  });

  it("drops the oldest tab past the limit", () => {
    const tabs = openBillTab([bill("1"), bill("2"), bill("3")], bill("4"), 3);
    assert.deepEqual(tabs.map((tab) => tab.id), ["2", "3", "4"]);
  });

  it("closes a tab, and leaves the list alone for a bill that is not open", () => {
    const tabs = [bill("1"), bill("2")];
    assert.deepEqual(closeBillTab(tabs, "1").map((tab) => tab.id), ["2"]);
    assert.equal(closeBillTab(tabs, "9"), tabs);
  });

  it("moves to the tab on the right after a close, else the one on the left", () => {
    const tabs = [bill("1"), bill("2"), bill("3")];
    assert.equal(tabAfterClose(tabs, "2"), "3");
    assert.equal(tabAfterClose(tabs, "3"), "2");
    assert.equal(tabAfterClose([bill("1")], "1"), null);
    assert.equal(tabAfterClose(tabs, "9"), null);
  });

  it("puts a viewed bill first in the recent list, once", () => {
    const recents = addRecentBill([bill("1"), bill("2"), bill("3")], bill("3"));
    assert.deepEqual(recents.map((recent) => recent.id), ["3", "1", "2"]);
  });

  it("returns the same recent list when the bill is already first", () => {
    const recents = [bill("1"), bill("2")];
    assert.equal(addRecentBill(recents, bill("1")), recents);
  });

  it("caps the recent list", () => {
    const recents = addRecentBill([bill("1"), bill("2")], bill("3"), 2);
    assert.deepEqual(recents.map((recent) => recent.id), ["3", "1"]);
  });

  it("reads a stored list and drops bad or repeated entries", () => {
    const raw = JSON.stringify([
      bill("1"),
      { id: "2", billNumber: "SB 2" },
      { id: 3, billNumber: "HB 3" },
      { id: "1", billNumber: "HB 1 again", title: "" },
      null,
      "x",
    ]);
    assert.deepEqual(parseBillRefs(raw), [bill("1"), { id: "2", billNumber: "SB 2", title: "" }]);
  });

  it("reads nothing from a missing or broken value", () => {
    assert.deepEqual(parseBillRefs(null), []);
    assert.deepEqual(parseBillRefs("{not json"), []);
    assert.deepEqual(parseBillRefs('{"id":"1"}'), []);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { billNumberPageWindow } from "./billNumberPage.ts";

const PAGE_SIZE = 25;

describe("billNumberPageWindow", () => {
  it("keeps a 30-match exact tier across two pages", () => {
    const page0 = billNumberPageWindow(0, PAGE_SIZE, 30);
    assert.deepEqual(page0.exactRange, { from: 0, to: 24 });
    assert.equal(page0.exactOnThisPage, 25);
    assert.equal(page0.residualNeed, 0);

    const page1 = billNumberPageWindow(1, PAGE_SIZE, 30);
    assert.deepEqual(page1.exactRange, { from: 25, to: 49 });
    assert.equal(page1.exactOnThisPage, 5);
    assert.equal(page1.residualNeed, 20);
    assert.equal(page1.residualFrom, 0);
  });

  it("continues the residual list on page 1 when only 10 exact matches exist", () => {
    const page1 = billNumberPageWindow(1, PAGE_SIZE, 10);
    assert.equal(page1.exactOnThisPage, 0);
    assert.equal(page1.residualFrom, 15);
    assert.equal(page1.residualNeed, PAGE_SIZE);
  });

  it("does not stop the exact tier at 16 rows", () => {
    const page0 = billNumberPageWindow(0, PAGE_SIZE, 16);
    assert.equal(page0.exactOnThisPage, 16);
    assert.equal(page0.residualNeed, 9);
    assert.equal(page0.residualFrom, 0);

    const page1 = billNumberPageWindow(1, PAGE_SIZE, 16);
    assert.equal(page1.exactOnThisPage, 0);
    assert.equal(page1.residualFrom, 9);
    assert.notEqual(page1.residualFrom, 0);
  });
});

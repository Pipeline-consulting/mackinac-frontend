import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sourceDateLabel } from "./sourceDate.ts";

const source = (metadata: Record<string, unknown>) => ({ metadata });

describe("sourceDateLabel", () => {
  it("shows a day as written, never shifted by time zone", () => {
    assert.equal(sourceDateLabel(source({ published_date: "2014-03-04", date_precision: "day" })), "Mar 4, 2014");
    assert.equal(sourceDateLabel(source({ published_date: "2014-01-01", date_precision: "day" })), "Jan 1, 2014");
    assert.equal(sourceDateLabel(source({ published_date: "2014-12-31T23:00:00Z" })), "Dec 31, 2014");
  });

  it("keeps a year a year", () => {
    assert.equal(sourceDateLabel(source({ published_date: "1973", date_precision: "year" })), "1973");
    // A day sent with year precision is still only the year.
    assert.equal(sourceDateLabel(source({ published_date: "1978-01-01", date_precision: "year" })), "1978");
  });

  it("names a bill's date as its introduction", () => {
    assert.equal(
      sourceDateLabel(source({ published_date: "2025-03-04", date_precision: "day", date_kind: "introduced" })),
      "Introduced Mar 4, 2025"
    );
  });

  it("says Date unknown when the source should have a date and has none", () => {
    assert.equal(sourceDateLabel(source({ published_date: null })), "Date unknown");
    assert.equal(sourceDateLabel(source({ published_date: "" })), "Date unknown");
    assert.equal(sourceDateLabel(source({ published_date: "soon" })), "Date unknown");
  });

  it("shows nothing for current law and for sources saved before dates were sent", () => {
    // Statutes and rules: the backend sends no published_date at all.
    assert.equal(sourceDateLabel(source({ title: "MCL 2.1", source: "Michigan Compiled Laws" })), null);
    assert.equal(sourceDateLabel({}), null);
    assert.equal(sourceDateLabel(null), null);
  });
});

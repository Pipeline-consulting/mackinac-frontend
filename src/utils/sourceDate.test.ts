import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sourceDateLabel } from "./sourceDate.ts";

const source = (metadata: Record<string, unknown>) => ({ metadata });
const dated = (published_date: unknown, published_precision: string | null, published_kind = "published") =>
  source({ published_date, published_precision, published_kind });

describe("sourceDateLabel", () => {
  it("shows a day as written, never shifted by time zone", () => {
    assert.equal(sourceDateLabel(dated("2014-03-04", "day")), "Mar 4, 2014");
    assert.equal(sourceDateLabel(dated("2014-01-01", "day")), "Jan 1, 2014");
    assert.equal(sourceDateLabel(dated("2014-12-31T23:00:00Z", "day")), "Dec 31, 2014");
  });

  it("keeps a year a year", () => {
    assert.equal(sourceDateLabel(dated("1973", "year", "issued")), "1973");
    // A day sent with year precision is still only the year.
    assert.equal(sourceDateLabel(dated("1978-01-01", "year", "enacted")), "1978");
  });

  it("names a bill's date as its introduction", () => {
    assert.equal(sourceDateLabel(dated("2025-03-04", "day", "introduced")), "Introduced Mar 4, 2025");
  });

  it("says Date unknown when the source should have a date and has none", () => {
    assert.equal(sourceDateLabel(dated(null, null)), "Date unknown");
    assert.equal(sourceDateLabel(dated("", null)), "Date unknown");
    assert.equal(sourceDateLabel(dated("soon", "day")), "Date unknown");
    assert.equal(sourceDateLabel(dated("nan", "day")), "Date unknown");
  });

  it("says Date unknown for a day that does not exist, instead of showing its year", () => {
    for (const value of ["2014-13-45", "2014-00-10", "2014-02-30", "2023-02-29", "2014-04-31"]) {
      assert.equal(sourceDateLabel(dated(value, "day")), "Date unknown", value);
    }
    assert.equal(sourceDateLabel(dated("2024-02-29", "day")), "Feb 29, 2024");
    // With year precision only the year is read.
    assert.equal(sourceDateLabel(dated("2014-13-45", "year", "enacted")), "2014");
  });

  it("shows the bare date for every kind except a bill's introduction", () => {
    for (const kind of ["published", "issued", "filed", "analysis", "enacted"]) {
      assert.equal(sourceDateLabel(dated("2014-03-04", "day", kind)), "Mar 4, 2014", kind);
    }
  });

  it("shows nothing for current law and for sources saved before dates were sent", () => {
    // Statutes and rules: the backend sends no published_kind.
    assert.equal(sourceDateLabel(source({ title: "MCL 2.1", source: "Michigan Compiled Laws" })), null);
    assert.equal(sourceDateLabel({}), null);
    assert.equal(sourceDateLabel(null), null);
  });

  it("ignores a raw published_date copied from search metadata", () => {
    // Older and classic-chat sources carry the article's raw field, unparsed.
    assert.equal(sourceDateLabel(source({ published_date: "2014-03-04" })), null);
    assert.equal(sourceDateLabel(source({ published_date: "nan" })), null);
  });
});

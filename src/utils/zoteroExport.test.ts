import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCslJson,
  cslDate,
  cslItem,
  siteName,
  zoteroFileName,
  type ExportLink,
} from "./zoteroExport.ts";

const captured: ExportLink = {
  id: "link-1",
  url: "https://www.mackinac.org/blog/school-choice",
  title: "School choice works",
  addedAt: "2026-11-24T14:03:54.123456+00:00",
  archive: {
    title: "Archive title",
    author: "Jarrett Skorup",
    publishedDate: "2026-05-04T12:00:00Z",
    description: "How &amp; why it works",
  },
};

const uncaptured: ExportLink = {
  id: "link-2",
  url: "https://example.com/page",
  title: "A page",
  addedAt: "2026-11-20T09:00:00+00:00",
  archive: null,
};

describe("cslDate", () => {
  it("reads a clear date, month or year", () => {
    assert.deepEqual(cslDate("2026-11-24"), { "date-parts": [[2026, 11, 24]] });
    assert.deepEqual(cslDate("2026-11"), { "date-parts": [[2026, 11]] });
    assert.deepEqual(cslDate("1999"), { "date-parts": [[1999]] });
  });

  it("uses the date as written for a date with a time, whatever its zone", () => {
    assert.deepEqual(cslDate("1999-03-01T12:00:00Z"), { "date-parts": [[1999, 3, 1]] });
    assert.deepEqual(cslDate("2026-11-24T23:30:00-05:00"), { "date-parts": [[2026, 11, 24]] });
    assert.deepEqual(cslDate("2026-11-24T14:03:54.123456+00:00"), { "date-parts": [[2026, 11, 24]] });
    assert.deepEqual(cslDate("2026-11-24 14:03:54"), { "date-parts": [[2026, 11, 24]] });
  });

  it("gives nothing for a missing, ambiguous or impossible date", () => {
    for (const value of [null, undefined, "", "  ", "01/07/2015 12:00:00", "Nov 24, 2026", "2026-13-01", "2026-02-30", "2026-00", "yesterday"]) {
      assert.equal(cslDate(value), null, String(value));
    }
    assert.deepEqual(cslDate("2024-02-29"), { "date-parts": [[2024, 2, 29]] });
    assert.equal(cslDate("2026-02-29"), null);
  });
});

describe("siteName", () => {
  it("is the host without www", () => {
    assert.equal(siteName("https://www.mackinac.org/blog"), "mackinac.org");
    assert.equal(siteName("https://legislature.mi.gov/x?y=1"), "legislature.mi.gov");
    assert.equal(siteName(" https://WWW.Example.com "), "example.com");
  });

  it("is null for an address with no host", () => {
    assert.equal(siteName("not a url"), null);
    assert.equal(siteName(""), null);
  });
});

describe("cslItem", () => {
  it("is a Web Page with everything the capture recorded", () => {
    assert.deepEqual(cslItem(captured), {
      id: "link-1",
      type: "webpage",
      title: "School choice works",
      URL: "https://www.mackinac.org/blog/school-choice",
      author: [{ literal: "Jarrett Skorup" }],
      issued: { "date-parts": [[2026, 5, 4]] },
      accessed: { "date-parts": [[2026, 11, 24]] },
      "container-title": "mackinac.org",
      abstract: "How & why it works",
    });
  });

  it("leaves out what a link without a capture does not have", () => {
    assert.deepEqual(cslItem(uncaptured), {
      id: "link-2",
      type: "webpage",
      title: "A page",
      URL: "https://example.com/page",
      accessed: { "date-parts": [[2026, 11, 20]] },
      "container-title": "example.com",
    });
  });

  it("leaves out a blank, missing-word or unclear value", () => {
    const item = cslItem({
      ...captured,
      archive: { title: null, author: "nan", publishedDate: "01/07/2015 12:00:00", description: "  " },
    });
    assert.ok(!("author" in item));
    assert.ok(!("issued" in item));
    assert.ok(!("abstract" in item));
  });

  it("gives each author its own name, as written", () => {
    const item = cslItem({ ...captured, archive: { ...captured.archive!, author: "Jane Doe; Skorup, Jarrett; nan" } });
    assert.deepEqual(item.author, [{ literal: "Jane Doe" }, { literal: "Skorup, Jarrett" }]);
  });

  it("falls back to the capture's title, then the address, for a blank title", () => {
    assert.equal(cslItem({ ...captured, title: "  " }).title, "Archive title");
    assert.equal(cslItem({ ...captured, title: "", archive: null }).title, captured.url);
  });
});

describe("buildCslJson", () => {
  it("is an array with one item per link, in order", () => {
    const parsed = JSON.parse(buildCslJson([captured, uncaptured]));
    assert.deepEqual(
      parsed.map((item: { id: string }) => item.id),
      ["link-1", "link-2"]
    );
  });

  it("keeps characters and breaks that JSON must escape", () => {
    const text = buildCslJson([{ ...uncaptured, title: 'He said "yes"\nthen left \\ ' }]);
    assert.equal(JSON.parse(text)[0].title, 'He said "yes"\nthen left \\');
    assert.ok(text.endsWith("]\n"));
  });
});

describe("zoteroFileName", () => {
  it("is the project's title as a plain file name", () => {
    assert.equal(zoteroFileName("School Choice Research"), "school-choice-research-zotero.json");
    assert.equal(zoteroFileName("  Café: Q4 / 2026!  "), "cafe-q4-2026-zotero.json");
  });

  it("falls back for a title with no letters or digits, and caps a long one", () => {
    assert.equal(zoteroFileName("日本語"), "project-zotero.json");
    assert.equal(zoteroFileName(""), "project-zotero.json");
    const long = zoteroFileName("a".repeat(200));
    assert.ok(long.length <= 60 + "-zotero.json".length);
  });
});

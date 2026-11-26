import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bylineNames,
  cslItem,
  cslItems,
  localDay,
  oldestFirst,
  publishedDate,
  webAddress,
  zoteroFileName,
  type ExportLink,
} from "./zoteroExport.ts";

const captured: ExportLink = {
  id: "link-1",
  url: "https://www.mackinac.org/blog/school-choice",
  title: "School choice works",
  addedAt: "2026-11-24T14:03:54.123456+00:00",
  archive: { title: "Captured title", author: "Jarrett Skorup", publishedDate: "2026-05-04T12:00:00Z" },
};

const withArchive = (archive: Partial<NonNullable<ExportLink["archive"]>>): ExportLink => ({
  ...captured,
  archive: { ...captured.archive!, ...archive },
});

/** Runs `check` as a user in that time zone. */
function inZone(zone: string, check: () => void) {
  const before = process.env.TZ;
  process.env.TZ = zone;
  try {
    check();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}

describe("publishedDate", () => {
  const read = (value: string | null | undefined, host: string | null = "example.com") =>
    publishedDate(value, host)?.["date-parts"][0] ?? null;

  it("reads a clear date, month or year", () => {
    assert.deepEqual(read("2026-11-24"), [2026, 11, 24]);
    assert.deepEqual(read("2026-11"), [2026, 11]);
    assert.deepEqual(read("1999"), [1999]);
    assert.deepEqual(read("2024-02-29"), [2024, 2, 29]);
  });

  it("uses the day as written in every date-with-time shape captures hold", () => {
    for (const time of [
      "T23:30:00-05:00",
      "T23:30:00-0500",
      "T23:30:00+00:00",
      "T23:30:00",
      "T23:30:00.12",
      "T23:30:00.123",
      "T23:30:00.123Z",
      "T23:30Z",
      " 23:30",
      " 23:30:00",
      " 23:30:00Z",
    ]) {
      assert.deepEqual(read(`2026-11-24${time}`), [2026, 11, 24], time);
    }
  });

  it("is no date when missing, unclear or not on the calendar", () => {
    for (const value of [null, undefined, "", "  ", "Nov 24, 2026", "May 26", "2026-13-01", "2026-02-29", "2026-00"]) {
      assert.equal(read(value), null, String(value));
    }
  });

  it("is no date for a site's empty date", () => {
    for (const value of ["0001-01-01T00:00:00Z", "0000", "0000-00-00"]) assert.equal(read(value), null, value);
  });

  it("reads month/day/year on michigan.gov only", () => {
    assert.deepEqual(read("01/07/2015 12:00:00", "www.michigan.gov"), [2015, 1, 7]);
    assert.deepEqual(read("5/20/2015", "michigan.gov"), [2015, 5, 20]);
    assert.equal(read("20/05/2015 12:00:00", "www.michigan.gov"), null);
    for (const host of ["example.com", "notmichigan.gov", "michigan.gov.example.com", null]) {
      assert.equal(read("01/07/2015 12:00:00", host), null, String(host));
    }
  });
});

describe("localDay", () => {
  it("is the user's day, not the UTC one", () => {
    const nineInMichigan = "2026-11-25T02:00:00.123456+00:00";
    inZone("America/Detroit", () => assert.deepEqual(localDay(nineInMichigan), { "date-parts": [[2026, 11, 24]] }));
    inZone("UTC", () => assert.deepEqual(localDay(nineInMichigan), { "date-parts": [[2026, 11, 25]] }));
    assert.equal(localDay("not a date"), null);
  });
});

describe("webAddress", () => {
  it("keeps a full address and completes one saved without https://", () => {
    assert.equal(webAddress(" https://example.com/a?b=c "), "https://example.com/a?b=c");
    assert.equal(webAddress("http://example.com"), "http://example.com");
    assert.equal(webAddress("boostpanda.ai"), "https://boostpanda.ai");
    assert.equal(webAddress("www.grandrapidsmi.gov/Departments/x"), "https://www.grandrapidsmi.gov/Departments/x");
  });

  it("keeps a file on a site", () => {
    for (const value of ["https://example.com/report.pdf", "https://report.pdf"]) assert.equal(webAddress(value), value);
    assert.equal(webAddress("example.com/report.pdf"), "https://example.com/report.pdf");
    assert.equal(webAddress("pdf.example.com"), "https://pdf.example.com");
  });

  it("is null for a file name or anything else", () => {
    for (const value of ["report.pdf", "my.report.final.PDF", "notes.docx", "file.tar.gz", "archive.zip", "Node.js", "report.pdf?page=2", "report.pdf#p2"]) {
      assert.equal(webAddress(value), null, value);
    }
    for (const value of ["", "New law in Michigan", "https://example.com and more", "mailto:a@example.com", "javascript:alert(1)", "/regulation/1", "word"]) {
      assert.equal(webAddress(value), null, value);
    }
  });
});

describe("an address the browser cannot read", () => {
  it("is skipped and counted, and the other links still export", () => {
    const base = { title: "T", addedAt: "2026-11-24T12:00:00+00:00", archive: null };
    for (const bad of ["example.com:99999/page", "example.com:0x1/page"]) {
      assert.equal(webAddress(bad), null, bad);
    }
    const { items, skipped } = cslItems([
      { ...base, id: "bad", url: "example.com:99999/page" },
      { ...base, id: "ok", url: "https://example.com/ok" },
    ]);
    assert.deepEqual(items.map((item) => item.id), ["ok"]);
    assert.equal(skipped, 1);
  });
});

describe("bylineNames", () => {
  it("drops the separator an email leaves behind", () => {
    assert.deepEqual(bylineNames("Jane Doe, jdoe@example.com"), ["Jane Doe"]);
    assert.deepEqual(bylineNames("By Jane Doe - jdoe@x.com"), ["Jane Doe"]);
    assert.deepEqual(bylineNames("jdoe@x.com, Jane Doe"), ["Jane Doe"]);
    assert.deepEqual(bylineNames("By Jane Doe; John Roe / jroe@x.com"), ["Jane Doe", "John Roe"]);
    assert.deepEqual(bylineNames("Skorup, Jarrett"), ["Skorup, Jarrett"]);
    assert.deepEqual(bylineNames("Jean-Luc Picard"), ["Jean-Luc Picard"]);
  });

  it("drops By, emails and what follows a bar", () => {
    assert.deepEqual(bylineNames("By Michael Van Beek"), ["Michael Van Beek"]);
    assert.deepEqual(bylineNames("by Kelly House"), ["Kelly House"]);
    assert.deepEqual(bylineNames("By Lucas Smolcic Larson | lsmolciclarson@mlive.com"), ["Lucas Smolcic Larson"]);
    assert.deepEqual(bylineNames("By Koby Levin | July 19, 2022, 11:00am UTC"), ["Koby Levin"]);
    assert.deepEqual(bylineNames("Jane Doe jdoe@example.com"), ["Jane Doe"]);
  });

  it("keeps each name as written", () => {
    assert.deepEqual(bylineNames("Jane Doe; Skorup, Jarrett; nan"), ["Jane Doe", "Skorup, Jarrett"]);
    assert.deepEqual(bylineNames("Byron Smith"), ["Byron Smith"]);
    assert.deepEqual(bylineNames("By Michael Van Beek and John Davidson"), ["Michael Van Beek and John Davidson"]);
  });

  it("is empty when no name is left", () => {
    for (const value of [null, undefined, "", "nan", "By", "By nan", "jdoe@example.com", "| x", "https://facebook.com/me", "www.example.com"]) {
      assert.deepEqual(bylineNames(value), [], String(value));
    }
  });
});

describe("cslItem", () => {
  it("is a Web Page with what the capture recorded", () => {
    inZone("America/Detroit", () =>
      assert.deepEqual(cslItem(captured), {
        id: "link-1",
        type: "webpage",
        title: "School choice works",
        URL: "https://www.mackinac.org/blog/school-choice",
        "container-title": "mackinac.org",
        author: [{ literal: "Jarrett Skorup" }],
        issued: { "date-parts": [[2026, 5, 4]] },
        accessed: { "date-parts": [[2026, 11, 24]] },
      })
    );
  });

  it("leaves out what a link without a capture does not have", () => {
    const item = cslItem({ ...captured, archive: null });
    assert.deepEqual(Object.keys(item!).sort(), ["URL", "accessed", "container-title", "id", "title", "type"]);
  });

  it("uses the capture's title when the link's is blank or an address", () => {
    for (const title of ["  ", captured.url, "https://example.com/other"]) {
      assert.equal(cslItem({ ...captured, title })?.title, "Captured title", title);
    }
    assert.equal(cslItem({ ...captured, title: "Node.js" })?.title, "Node.js");
  });

  it("uses the address when the capture's title is no better", () => {
    for (const title of [null, "", "Untitled", "Just a moment...", "PDF Archive", captured.url]) {
      assert.equal(cslItem({ ...withArchive({ title }), title: captured.url })?.title, captured.url, String(title));
    }
  });

  it("completes an address saved without https://", () => {
    const item = cslItem({ ...captured, url: "boostpanda.ai", title: "boostpanda.ai", archive: null });
    assert.equal(item?.URL, "https://boostpanda.ai");
    assert.equal(item?.title, "https://boostpanda.ai");
    assert.equal(item?.["container-title"], "boostpanda.ai");
  });
});

describe("oldestFirst", () => {
  it("orders by the day saved, an unreadable date last, ties by id", () => {
    const at = (id: string, addedAt: string) => ({ id, url: "https://e.com", title: "t", addedAt, archive: null });
    const order = oldestFirst([
      at("c", "2026-11-24T12:00:00+00:00"),
      at("x", "not a date"),
      at("a", "2026-11-20T12:00:00+00:00"),
      at("y", ""),
      at("b", "2026-11-22T12:00:00+00:00"),
      at("a2", "2026-11-20T12:00:00+00:00"),
    ]);
    assert.deepEqual(order.map((link) => link.id), ["a", "a2", "b", "c", "x", "y"]);
  });
});

describe("cslItems", () => {
  it("keeps the order and counts links that are not web addresses", () => {
    const { items, skipped } = cslItems([captured, { ...captured, id: "x", url: "New law in Michigan" }, { ...captured, id: "link-3" }]);
    assert.deepEqual(items.map((item) => item.id), ["link-1", "link-3"]);
    assert.equal(skipped, 1);
    assert.deepEqual(cslItems([]), { items: [], skipped: 0 });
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
    assert.equal(zoteroFileName("a".repeat(200)).length, 60 + "-zotero.json".length);
  });
});

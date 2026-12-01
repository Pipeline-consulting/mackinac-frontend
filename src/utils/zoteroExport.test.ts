import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bylineNames,
  citationsInBatches,
  cslItem,
  documentItem,
  exportItems,
  localDay,
  oldestFirst,
  publishedDate,
  webAddress,
  zoteroFileName,
  type DocumentCitation,
  type ExportDocument,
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
    const { items, skipped } = exportItems(
      [
        { ...base, id: "bad", url: "example.com:99999/page" },
        { ...base, id: "ok", url: "https://example.com/ok" },
      ],
      [],
      new Map()
    );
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

const none = new Map<string, DocumentCitation>();

describe("exportItems with links only", () => {
  it("keeps the order and counts links that are not web addresses", () => {
    const { items, skipped, combined } = exportItems(
      [captured, { ...captured, id: "x", url: "New law in Michigan" }, { ...captured, id: "link-3", url: "https://example.com/other" }],
      [],
      none
    );
    assert.deepEqual(items.map((item) => item.id), ["link-1", "link-3"]);
    assert.equal(skipped, 1);
    assert.equal(combined, 0);
    assert.deepEqual(exportItems([], [], none), { items: [], skipped: 0, combined: 0 });
  });
});

const doc = (over: Partial<ExportDocument> = {}): ExportDocument => ({
  id: "doc-row-1",
  docId: "rec-1",
  title: "Saved title",
  addedAt: "2026-11-30T20:04:48.420993+00:00",
  sectionNumber: null,
  ruleStart: null,
  ruleEnd: null,
  ...over,
});

const MCL = "Michigan Compiled Laws";
const MAC = "Michigan Administrative Code";
const ARTICLES = "Mackinac Website Publications/Articles";

describe("documentItem", () => {
  it("is a Statute for a law, with the code, section, address and day linked", () => {
    inZone("America/Detroit", () =>
      assert.deepEqual(
        documentItem(doc(), {
          source: MCL,
          title: "380.1201 Board; business to be conducted",
          section_number: "380.1201",
          url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-380-1201",
        }),
        {
          id: "doc-row-1",
          type: "legislation",
          title: "380.1201 Board; business to be conducted",
          URL: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-380-1201",
          "container-title": MCL,
          section: "380.1201",
          accessed: { "date-parts": [[2026, 11, 30]] },
        }
      )
    );
  });

  it("is a Statute for a rule, with its range and no address that was not stored", () => {
    const item = documentItem(doc({ title: "Regulation No. 537" }), {
      source: MAC,
      title: "Regulation No. 537. Cucumbers for Pickling",
      rule_start: "R 285.537.1",
      rule_end: "R 285.537.4",
    });
    assert.equal(item.type, "legislation");
    assert.equal(item["container-title"], MAC);
    assert.equal(item.section, "R 285.537.1-R 285.537.4");
    assert.equal("URL" in item, false);
    assert.equal(
      documentItem(doc(), { source: MAC, rule_start: "R 1.1", rule_end: "R 1.1" }).section,
      "R 1.1"
    );
    assert.equal(documentItem(doc(), { source: MAC, rule_start: "R 1.1" }).section, "R 1.1");
  });

  it("reads a section or rule range the record lacks from what was saved at linking", () => {
    assert.equal(documentItem(doc({ sectionNumber: "500.3718" }), { source: MCL, title: "T" }).section, "500.3718");
    assert.equal(
      documentItem(doc({ ruleStart: "R 2.1", ruleEnd: "R 2.9" }), { source: MAC, title: "T" }).section,
      "R 2.1-R 2.9"
    );
    assert.equal("section" in documentItem(doc(), { source: MCL, title: "T" }), false);
  });

  it("is a Web Page for an article, by its source and not the saved label", () => {
    const item = documentItem(doc(), {
      source: ARTICLES,
      title: "Disconnect with Michigan Reconnect continues",
      url: "https://www.mackinac.org/blog/2023/disconnect-with-michigan-reconnect-continues",
      published_date: "2023-07-28",
      authors: ["Van Beek, Michael", "Hayes, Jason"],
    });
    assert.equal(item.type, "webpage");
    assert.equal(item["container-title"], "mackinac.org");
    assert.deepEqual(item.author, [
      { family: "Van Beek", given: "Michael" },
      { family: "Hayes", given: "Jason" },
    ]);
    assert.deepEqual(item.issued, { "date-parts": [[2023, 7, 28]] });
    assert.equal("section" in item, false);
  });

  it("keeps an author that is not 'Last, First' whole, and drops none and unclear dates", () => {
    const item = documentItem(doc(), {
      source: ARTICLES,
      authors: ["Mackinac Center Staff", "Smith, Jr., John", "nan", "  "],
      published_date: "NaT",
      url: "https://www.mackinac.org/9047",
    });
    assert.deepEqual(item.author, [{ literal: "Mackinac Center Staff" }, { literal: "Smith, Jr., John" }]);
    assert.equal("issued" in item, false);
    assert.equal("author" in documentItem(doc(), { source: ARTICLES, authors: [] }), false);
    assert.equal("author" in documentItem(doc(), { source: ARTICLES }), false);
  });

  it("is a Document for any other source, with its address when one is stored", () => {
    const item = documentItem(doc(), { source: "Michigan Attorney General Opinions", title: "OAG 7301", url: "https://ag.example.gov/7301" });
    assert.equal(item.type, "document");
    assert.equal(item.URL, "https://ag.example.gov/7301");
    assert.equal("container-title" in item, false);
    assert.equal("URL" in documentItem(doc(), { source: "Michigan Constitution Archive", title: "Art 1" }), false);
  });

  it("leaves out an address that is not a web address", () => {
    assert.equal("URL" in documentItem(doc(), { source: MCL, url: "not an address" }), false);
  });

  it("uses the saved title alone for a record that cannot be found, as a Document", () => {
    const item = documentItem(doc({ title: "Part 4. Emissions Limitations" }), undefined);
    assert.equal(item.type, "document");
    assert.equal(item.title, "Part 4. Emissions Limitations");
    assert.deepEqual(Object.keys(item).sort(), ["accessed", "id", "title", "type"]);
  });

  it("exports a whole chapter or act as a Statute of the Compiled Laws, with its saved title", () => {
    const item = documentItem(doc({ docId: null, title: "Act 106 of 1945" }), undefined);
    assert.equal(item.type, "legislation");
    assert.equal(item.title, "Act 106 of 1945");
    assert.equal(item["container-title"], MCL);
    assert.equal("URL" in item, false);
  });

  it("cleans each author as the reader does before splitting last and first name", () => {
    const authors = (names: string[]) => documentItem(doc(), { source: ARTICLES, authors: names }).author;
    assert.deepEqual(authors(["Skorup, nan"]), [{ literal: "Skorup" }]);
    assert.deepEqual(authors(["Jarrett Skorup, nan"]), [{ literal: "Jarrett Skorup" }]);
    assert.deepEqual(authors(["Glaser , Peter  S."]), [{ family: "Glaser", given: "Peter S." }]);
    assert.deepEqual(authors(["O&#8217;Brien, Pat"]), [{ family: "O’Brien", given: "Pat" }]);
    // A space in the last name is common ("De Alessi, Michael"): still last, first.
    assert.deepEqual(authors(["De Alessi, Michael"]), [{ family: "De Alessi", given: "Michael" }]);
    assert.equal(documentItem(doc(), { source: ARTICLES, authors: ["nan,", "N&#47;A"] }).author, undefined);
  });

  it("falls back to the saved title when the record's is blank, and to a name when both are", () => {
    assert.equal(documentItem(doc({ title: "Saved" }), { source: MCL, title: "  " }).title, "Saved");
    assert.equal(documentItem(doc({ title: " " }), undefined).title, "Untitled");
  });
});

describe("exportItems with library documents", () => {
  const citations = new Map<string, DocumentCitation>([
    ["rec-1", { source: MCL, title: "380.1201 Board", section_number: "380.1201", url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-380-1201" }],
    ["rec-2", { source: ARTICLES, title: "Right-to-Work in Michigan", url: "https://www.mackinac.org/19442", authors: ["Skorup, Jarrett"], published_date: "2013-05-01" }],
  ]);

  it("exports documents with links, oldest first, and skips only links", () => {
    const { items, skipped, combined } = exportItems(
      [
        { ...captured, id: "l1", url: "https://example.com/a", addedAt: "2026-11-24T12:00:00+00:00" },
        { ...captured, id: "l2", url: "New law in Michigan", addedAt: "2026-11-25T12:00:00+00:00" },
      ],
      [
        doc({ id: "d1", docId: "rec-1", addedAt: "2026-11-26T12:00:00+00:00" }),
        doc({ id: "d2", docId: "rec-2", addedAt: "2026-11-20T12:00:00+00:00" }),
        doc({ id: "d3", docId: null, title: "Act 1 of 1999", addedAt: "2026-11-27T12:00:00+00:00" }),
      ],
      citations
    );
    assert.deepEqual(items.map((item) => item.id), ["d2", "l1", "d1", "d3"]);
    assert.deepEqual(items.map((item) => item.type), ["webpage", "webpage", "legislation", "legislation"]);
    assert.equal(skipped, 1);
    assert.equal(combined, 0);
  });

  it("exports a project that has only library documents", () => {
    const { items } = exportItems([], [doc({ docId: "rec-1" })], citations);
    assert.equal(items.length, 1);
  });

  it("does not fail for a record the library no longer holds", () => {
    const { items } = exportItems([], [doc({ id: "gone", docId: "missing-record", title: "Old rule" })], citations);
    assert.deepEqual(items.map((item) => [item.id, item.title, item.type]), [["gone", "Old rule", "document"]]);
  });
});

describe("exportItems combining copies", () => {
  const link = (id: string, url: string, over: Partial<ExportLink> = {}): ExportLink => ({
    id,
    url,
    title: url,
    addedAt: "2026-11-24T12:00:00+00:00",
    archive: null,
    ...over,
  });
  const run = (links: ExportLink[], documents: ExportDocument[] = [], citations = new Map<string, DocumentCitation>()) =>
    exportItems(links, documents, citations);

  it("combines a link saved several times into one item and counts the rest", () => {
    const { items, combined } = run([
      link("a", "https://example.com/p"),
      link("b", "https://example.com/p", { addedAt: "2026-11-25T12:00:00+00:00" }),
      link("c", "https://example.com/p", { addedAt: "2026-11-26T12:00:00+00:00" }),
      link("d", "https://example.com/other"),
    ]);
    assert.deepEqual(items.map((item) => item.id), ["a", "d"]);
    assert.equal(combined, 2);
  });

  it("treats http, www, a trailing slash and host case as the same page", () => {
    const { items, combined } = run([
      link("a", "https://example.com/p"),
      link("b", "http://www.Example.com/p/"),
      link("c", "example.com/p"),
    ]);
    assert.equal(items.length, 1);
    assert.equal(combined, 2);
  });

  it("keeps pages apart that differ in query, path case or #fragment", () => {
    const { items, combined } = run([
      link("a", "https://www.mackinac.org/S2019-04#regulatory-competition"),
      link("b", "https://www.mackinac.org/S2019-04#labor"),
      link("c", "https://www.mackinac.org/S2019-04"),
      link("d", "https://example.com/a?id=1"),
      link("e", "https://example.com/a?id=2"),
      link("f", "https://example.com/A"),
      link("g", "https://example.com/a"),
    ]);
    assert.equal(items.length, 7);
    assert.equal(combined, 0);
  });

  it("takes the access date from the oldest copy, and the first real title, author and date from any copy", () => {
    inZone("UTC", () => {
      const { items } = run([
        link("new", "https://example.com/p", { addedAt: "2026-11-26T12:00:00+00:00", title: "Real title", archive: { title: null, author: "Jane Doe", publishedDate: "2026-05-04" } }),
        link("old", "https://example.com/p", { addedAt: "2026-11-20T12:00:00+00:00" }),
      ]);
      assert.equal(items.length, 1);
      assert.equal(items[0].id, "old");
      assert.equal(items[0].title, "Real title");
      assert.deepEqual(items[0].author, [{ literal: "Jane Doe" }]);
      assert.deepEqual(items[0].issued, { "date-parts": [[2026, 5, 4]] });
      assert.deepEqual(items[0].accessed, { "date-parts": [[2026, 11, 20]] });
    });
  });

  it("keeps the first real title of the oldest copy when the copies are titled differently", () => {
    const { items } = run([
      link("b", "https://example.com/p", { addedAt: "2026-11-25T12:00:00+00:00", title: "Second" }),
      link("a", "https://example.com/p", { addedAt: "2026-11-24T12:00:00+00:00", title: "First" }),
    ]);
    assert.equal(items[0].title, "First");
  });

  it("exports a library document and a link to the same page once, as the library document", () => {
    const citations = new Map<string, DocumentCitation>([
      ["rec-1", { source: ARTICLES, title: "Right-to-Work in Michigan", url: "https://www.mackinac.org/19442", authors: ["Skorup, Jarrett"] }],
    ]);
    const { items, combined } = run(
      [link("l", "https://www.mackinac.org/19442/", { addedAt: "2026-11-01T12:00:00+00:00" })],
      [doc({ id: "d", docId: "rec-1", addedAt: "2026-11-30T12:00:00+00:00" })],
      citations
    );
    assert.equal(items.length, 1);
    assert.equal(combined, 1);
    assert.equal(items[0].id, "d");
    assert.equal(items[0].title, "Right-to-Work in Michigan");
    assert.deepEqual(items[0].author, [{ family: "Skorup", given: "Jarrett" }]);
    // The link was saved first.
    assert.deepEqual(items[0].accessed, localDay("2026-11-01T12:00:00+00:00"));
  });

  it("keeps two different library records apart when they share an address", () => {
    // Real: MCL 380.1341 and 380.1341a are two repealed sections with one address.
    const shared = "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-380-1341a";
    const citations = new Map<string, DocumentCitation>([
      ["rec-a", { source: MCL, title: "380.1341 Repealed", section_number: "380.1341", url: shared }],
      ["rec-b", { source: MCL, title: "380.1341a Repealed", section_number: "380.1341a", url: shared }],
    ]);
    const { items, combined } = run([], [doc({ id: "d1", docId: "rec-a" }), doc({ id: "d2", docId: "rec-b" })], citations);
    assert.deepEqual(items.map((item) => item.section), ["380.1341", "380.1341a"]);
    assert.equal(combined, 0);
  });

  it("joins a saved link to the oldest library record that has its address, and no other", () => {
    const shared = "https://www.mackinac.org/labor";
    const citations = new Map<string, DocumentCitation>([
      ["rec-a", { source: ARTICLES, title: "Labor Policy Initiative", url: shared }],
      ["rec-b", { source: ARTICLES, title: "Another page on the same address", url: shared }],
    ]);
    const { items, combined } = run(
      [link("l", shared, { addedAt: "2026-11-01T12:00:00+00:00" })],
      [
        doc({ id: "d1", docId: "rec-a", addedAt: "2026-11-05T12:00:00+00:00" }),
        doc({ id: "d2", docId: "rec-b", addedAt: "2026-11-06T12:00:00+00:00" }),
      ],
      citations
    );
    assert.deepEqual(items.map((item) => item.id), ["d1", "d2"]);
    assert.equal(combined, 1);
  });

  it("combines one record linked twice, with or without an address", () => {
    const citations = new Map<string, DocumentCitation>([
      ["rec-1", { source: MCL, title: "T", url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-1-1" }],
    ]);
    const { items, combined } = run([], [doc({ id: "d1", docId: "rec-1" }), doc({ id: "d2", docId: "rec-1" })], citations);
    assert.equal(items.length, 1);
    assert.equal(combined, 1);
  });

  it("orders a combined item by its oldest copy", () => {
    const citations = new Map<string, DocumentCitation>([["rec-1", { source: ARTICLES, title: "Article", url: "https://www.mackinac.org/9047" }]]);
    const { items } = run(
      [
        link("old", "https://www.mackinac.org/9047", { addedAt: "2026-10-01T12:00:00+00:00" }),
        link("mid", "https://example.com/mid", { addedAt: "2026-11-01T12:00:00+00:00" }),
      ],
      [doc({ id: "d1", docId: "rec-1", addedAt: "2026-11-20T12:00:00+00:00" })],
      citations
    );
    assert.deepEqual(items.map((item) => item.id), ["d1", "mid"]);
  });

  it("exports a project of distinct links exactly as the links-only export did", () => {
    const links = [
      captured,
      { ...captured, id: "l2", url: "boostpanda.ai", title: "boostpanda.ai", archive: null, addedAt: "2026-11-25T12:00:00+00:00" },
      { ...captured, id: "l3", url: "https://example.com/c", archive: { title: null, author: "By Jane Doe | jdoe@example.com", publishedDate: "2026-05-04" }, addedAt: "2026-11-26T12:00:00+00:00" },
    ];
    const { items, skipped, combined } = exportItems(links, [], none);
    assert.deepEqual(items, links.map((link) => cslItem(link)));
    assert.equal(skipped, 0);
    assert.equal(combined, 0);
  });

  it("combines a record linked twice even when it has no address", () => {
    const citations = new Map<string, DocumentCitation>([["rec-9", { source: MAC, title: "Rule", rule_start: "R 1.1" }]]);
    const { items, combined } = run([], [doc({ id: "d1", docId: "rec-9" }), doc({ id: "d2", docId: "rec-9" })], citations);
    assert.equal(items.length, 1);
    assert.equal(combined, 1);
  });

  it("does not combine two different records without an address, or chapters and acts", () => {
    const citations = new Map<string, DocumentCitation>([
      ["rec-8", { source: MAC, title: "Rule 8" }],
      ["rec-9", { source: MAC, title: "Rule 9" }],
    ]);
    const { items, combined } = run(
      [],
      [doc({ id: "d1", docId: "rec-8" }), doc({ id: "d2", docId: "rec-9" }), doc({ id: "d3", docId: null, title: "Act 1" }), doc({ id: "d4", docId: null, title: "Act 1" })],
      citations
    );
    assert.equal(items.length, 4);
    assert.equal(combined, 0);
  });

  it("puts a copy with an unreadable date last without losing the readable access date", () => {
    const { items } = run([
      link("x", "https://example.com/p", { addedAt: "not a date" }),
      link("a", "https://example.com/p", { addedAt: "2026-11-20T12:00:00+00:00" }),
    ]);
    assert.equal(items.length, 1);
    assert.equal(items[0].id, "a");
    assert.ok(items[0].accessed);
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

describe("citationsInBatches", () => {
  const recorder = () => {
    const calls: string[][] = [];
    const fetchBatch = async (ids: string[]) => {
      calls.push(ids);
      return ids.map((id) => ({ id, source: MCL, title: `Record ${id}` }));
    };
    return { calls, fetchBatch };
  };

  it("asks for each record once, in batches of the given size", async () => {
    const { calls, fetchBatch } = recorder();
    const ids = Array.from({ length: 250 }, (_, n) => `rec-${n}`);
    const found = await citationsInBatches([...ids, "rec-0", "rec-1"], fetchBatch, 100);
    assert.deepEqual(calls.map((batch) => batch.length), [100, 100, 50]);
    assert.equal(new Set(calls.flat()).size, 250);
    assert.equal(found.size, 250);
    assert.equal(found.get("rec-7")?.title, "Record rec-7");
  });

  it("asks nothing for chapters and acts, which have no record", async () => {
    const { calls, fetchBatch } = recorder();
    const found = await citationsInBatches([null, null], fetchBatch, 100);
    assert.equal(calls.length, 0);
    assert.equal(found.size, 0);
    assert.equal((await citationsInBatches([], fetchBatch, 100)).size, 0);
  });

  it("leaves out a record the library does not return", async () => {
    const found = await citationsInBatches(["here", "gone"], async () => [{ id: "here", source: MCL }], 100);
    assert.deepEqual([...found.keys()], ["here"]);
  });

  it("fails the whole lookup when any batch fails, and sends no batch after it", async () => {
    let call = 0;
    const flaky = async (ids: string[]) => {
      call += 1;
      if (call === 2) throw new Error("HTTP 500");
      return ids.map((id) => ({ id, source: MCL }));
    };
    const ids = Array.from({ length: 250 }, (_, n) => `rec-${n}`);
    await assert.rejects(citationsInBatches(ids, flaky, 100), /HTTP 500/);
    assert.equal(call, 2);
  });

  it("sends one batch at a time", async () => {
    let inFlight = 0;
    let most = 0;
    const slow = async (ids: string[]) => {
      inFlight += 1;
      most = Math.max(most, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 5));
      inFlight -= 1;
      return ids.map((id) => ({ id, source: MCL }));
    };
    const found = await citationsInBatches(Array.from({ length: 250 }, (_, n) => `rec-${n}`), slow, 100);
    assert.equal(most, 1);
    assert.equal(found.size, 250);
  });
});

describe("combining a library record with saved links", () => {
  const legislature = "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-380-1201";
  const savedPage = (over: Partial<ExportLink> = {}): ExportLink => ({
    id: "link",
    url: legislature,
    title: "Michigan Legislature - Section 380.1201",
    addedAt: "2026-11-01T12:00:00+00:00",
    archive: { title: null, author: "Michigan Legislature", publishedDate: "2025-03-01" },
    ...over,
  });

  it("keeps a statute's own fields: no author or date from a saved page of it", () => {
    const citations = new Map<string, DocumentCitation>([["rec-1", { source: MCL, title: "380.1201 Board", section_number: "380.1201", url: legislature }]]);
    const { items, combined } = exportItems([savedPage()], [doc({ docId: "rec-1" })], citations);
    assert.equal(combined, 1);
    assert.equal(items[0].type, "legislation");
    assert.equal(items[0].title, "380.1201 Board");
    assert.equal("author" in items[0], false);
    assert.equal("issued" in items[0], false);
  });

  it("lets a real title on a saved link replace the Untitled stand-in", () => {
    const citations = new Map<string, DocumentCitation>([["rec-1", { source: "Michigan Attorney General Opinions", url: "https://ag.example.gov/7301" }]]);
    const { items } = exportItems(
      [savedPage({ url: "https://ag.example.gov/7301", title: "Opinion No. 7301", archive: null })],
      [doc({ docId: "rec-1", title: " " })],
      citations
    );
    assert.equal(items[0].title, "Opinion No. 7301");
  });

  it("uses the saved title when the record's title is a missing-value word", () => {
    for (const stored of ["nan", "NaN", "None"]) {
      assert.equal(documentItem(doc({ title: "Saved title" }), { source: ARTICLES, title: stored }).title, "Saved title", stored);
    }
  });
});

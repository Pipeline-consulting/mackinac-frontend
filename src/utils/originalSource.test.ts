import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { documentOriginalUrl, originalUrlForChatSource, storedOriginalUrl } from "./originalSource.ts";

const OAG = "https://www.ag.state.mi.us/opinion/datafiles/2020s/op10410.htm";

describe("storedOriginalUrl (PIP-896)", () => {
  it("takes source_url first, then original_url, then url", () => {
    assert.equal(storedOriginalUrl({ source_url: OAG, url: "https://x.example/a" }), OAG);
    assert.equal(storedOriginalUrl({ original_url: "https://o.example/a", url: "https://x.example/a" }), "https://o.example/a");
    assert.equal(storedOriginalUrl({ url: "https://www.mackinac.org/123" }), "https://www.mackinac.org/123");
  });

  it("looks through every record for a field before trying the next field", () => {
    assert.equal(storedOriginalUrl({ url: "https://x.example/a" }, { source_url: OAG }), OAG);
  });

  it("skips paths that are not a web address and the app's own reader pages", () => {
    assert.equal(storedOriginalUrl({ source_url: "preservica:1963-2022/ag-report_1978.pdf#pages=1" }), undefined);
    assert.equal(storedOriginalUrl({ url: "/regulation/abc" }), undefined);
    assert.equal(storedOriginalUrl({ url: "https://research.mackinac.org/regulation/abc" }), undefined);
    assert.equal(storedOriginalUrl({ source_url: "  " }, null, undefined), undefined);
    assert.equal(storedOriginalUrl({ source_url: 12 as unknown as string }), undefined);
  });

  it("keeps a site whose path only contains the word regulation", () => {
    const page = "https://www.michigan.gov/lara/bureau-list/regulation/rules";
    assert.equal(storedOriginalUrl({ source_url: page }), page);
  });

  it("keeps the exact record a statute's stored address names", () => {
    const amended = "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-388-1764l-amended";
    assert.equal(storedOriginalUrl({ source_url: amended, section_number: "388.1764l" }), amended);
  });
});

describe("originalUrlForChatSource (PIP-896)", () => {
  it("never links the app's own reader page, whatever the host", () => {
    assert.equal(originalUrlForChatSource({ metadata: { source_url: "https://staging.example/regulation/abc" } }), undefined);
    assert.equal(
      originalUrlForChatSource({ metadata: { source: "Michigan Compiled Laws", citation_label: "MCL 1.1", source_url: "https://research.mackinac.org/regulation/x" } }),
      "https://legislature.mi.gov/Laws/MCL?objectName=MCL-1-1"
    );
  });

  it("uses the address the backend sends", () => {
    assert.equal(
      originalUrlForChatSource({ metadata: { source: "Michigan Attorney General Opinions", source_url: OAG } }),
      OAG
    );
  });

  it("builds a statute's legislature page for a chat saved before the backend sent one", () => {
    assert.equal(
      originalUrlForChatSource({ metadata: { source: "Michigan Compiled Laws", citation_label: "MCL 388.1764L" } }),
      "https://legislature.mi.gov/Laws/MCL?objectName=MCL-388-1764l"
    );
  });

  it("builds a rule's page from its label, the first rule of a span", () => {
    assert.equal(
      originalUrlForChatSource({ metadata: { source: "Michigan Administrative Code", citation_label: "R 285.112.1" } }),
      "https://legislature.mi.gov/Laws/MAC?objectName=R-285-112-1"
    );
    assert.equal(
      originalUrlForChatSource({ metadata: { source: "Michigan Administrative Code", citation_label: "R 285.112.1 to R 285.112.9" } }),
      "https://legislature.mi.gov/Laws/MAC?objectName=R-285-112-1"
    );
  });

  it("has no original for a source that carries none", () => {
    assert.equal(originalUrlForChatSource({ metadata: { source: "Michigan Court Opinions", citation_label: "DeFrain v. State Farm" } }), undefined);
    assert.equal(originalUrlForChatSource({ metadata: { source: "Michigan Compiled Laws", citation_label: "Act 451 of 1994" } }), undefined);
    assert.equal(originalUrlForChatSource({ metadata: { source_url: "preservica:x.pdf" } }), undefined);
    assert.equal(originalUrlForChatSource({ url: "/regulation/abc" }), undefined);
  });

  it("copes with odd input", () => {
    for (const value of [null, undefined, "text", 3, {}, { metadata: null }]) {
      assert.equal(originalUrlForChatSource(value), undefined);
    }
  });
});

describe("documentOriginalUrl (PIP-896)", () => {
  const PDF = "https://www.legislature.mi.gov/documents/a.pdf";
  const STORED = "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-206-30b";

  it("takes the formatter's own link first", () => {
    assert.equal(documentOriginalUrl(PDF, { source_url: STORED }, {}), PDF);
  });

  it("takes the stored address before one built from the section", () => {
    assert.equal(
      documentOriginalUrl(undefined, { source: "Michigan Compiled Laws", section_number: "206.30", source_url: STORED }, {}),
      STORED
    );
  });

  it("builds the legislature page when nothing is stored", () => {
    assert.equal(
      documentOriginalUrl(undefined, { source: "Michigan Compiled Laws", section_number: "206.30" }, { id: "x" }),
      "https://legislature.mi.gov/Laws/MCL?objectName=MCL-206-30"
    );
    assert.equal(
      documentOriginalUrl(undefined, {}, { source: "Michigan Administrative Code", section_number: "285.112.1" }),
      "https://legislature.mi.gov/Laws/MAC?objectName=R-285-112-1"
    );
  });

  it("has no link when there is nothing to use", () => {
    assert.equal(documentOriginalUrl(undefined, { source: "Michigan Court Opinions" }, {}), undefined);
    assert.equal(documentOriginalUrl(undefined, null, undefined), undefined);
  });
});


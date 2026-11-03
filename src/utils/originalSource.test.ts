import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { originalUrlForChatSource, storedOriginalUrl } from "./originalSource.ts";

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
});

describe("originalUrlForChatSource (PIP-896)", () => {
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

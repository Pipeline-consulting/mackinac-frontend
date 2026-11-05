import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  linkMclReferencesInHtml,
  mclSectionsInHtml,
  mclSectionsInPlainText,
  splitMclReaderText,
} from "./mclReaderLinks.ts";
import type { MclDocs, MclResolution } from "./mclReferences.ts";

const found = (docId: string): MclResolution => ({ docId, docIds: new Set([docId]) });
const strip = (html: string) => html.replace(/<[^>]*>/g, "");
const countLinks = (html: string) => (html.match(/ data-mcl-section="/g) ?? []).length;

// The sentence of MCL 388.1764l that PIP-1381 is about.
const SENTENCE =
  "<p>...a list of legislatively directed spending items, as defined in sections 364 and 364a of " +
  "the management and budget act, 1984 PA 431, MCL 18.1364 and 18.1364a, that were...</p>";

const docs = (entries: Record<string, MclResolution | null>): MclDocs => new Map(Object.entries(entries));
const BOTH = docs({ "18.1364": found("aaa111"), "18.1364a": found("bbb222") });

describe("linkMclReferencesInHtml (PIP-1381)", () => {
  it("links each cited section of 'MCL 18.1364 and 18.1364a'", () => {
    const html = linkMclReferencesInHtml(SENTENCE, BOTH);
    assert.match(html, /<a class="[^"]*mcl-xref[^"]*" href="\/regulation\/aaa111"[^>]*>MCL 18\.1364<\/a> and /);
    assert.match(html, /<a class="[^"]*mcl-xref[^"]*" href="\/regulation\/bbb222"[^>]*>18\.1364a<\/a>,/);
    assert.equal(countLinks(html), 2);
  });

  it("opens each link in a new browser tab when no reader tab handles it", () => {
    const html = linkMclReferencesInHtml(SENTENCE, BOTH);
    assert.match(html, /data-mcl-doc="aaa111" data-mcl-section="18\.1364" target="_blank" rel="noopener noreferrer"/);
  });

  it("leaves the visible text exactly as it was", () => {
    assert.equal(strip(linkMclReferencesInHtml(SENTENCE, BOTH)), strip(SENTENCE));
  });

  it("never links a plain number, a section without MCL, or a public act", () => {
    const every = docs({ "364": found("x"), "364a": found("y"), "18.1364": found("z"), "431": found("w") });
    const html = "<p>sections 364 and 364a, 1984 PA 431, 18.1364, $1,500.25 and 12.5 percent</p>";
    assert.equal(linkMclReferencesInHtml(html, every), html);
  });

  it("marks a section the library does not hold, with a tooltip and no address", () => {
    const html = linkMclReferencesInHtml("<p>See MCL 18.9999.</p>", docs({ "18.9999": null }));
    assert.match(
      html,
      /<span class="[^"]*mcl-xref-missing[^"]*"[^>]*title="Not in library"[^>]*aria-disabled="true">MCL 18\.9999<\/span>\./
    );
    assert.ok(!html.includes("href"));
  });

  it("links the sections it knows and marks the missing one in the same sentence", () => {
    const html = linkMclReferencesInHtml(SENTENCE, docs({ "18.1364": found("aaa111"), "18.1364a": null }));
    assert.match(
      html,
      /<a class="[^"]*mcl-xref[^"]*"[^>]*>MCL 18\.1364<\/a> and <span class="[^"]*mcl-xref-missing[^"]*"[^>]*>18\.1364a<\/span>/
    );
  });

  it("leaves a section that was not looked up exactly as written", () => {
    assert.equal(linkMclReferencesInHtml(SENTENCE, docs({})), SENTENCE);
    const partial = linkMclReferencesInHtml(SENTENCE, docs({ "18.1364a": found("bbb222") }));
    assert.ok(partial.includes("MCL 18.1364 and <a"), partial);
    assert.equal(countLinks(partial), 1);
  });

  it("does not link the section being read, by number or by record", () => {
    const heading = '<h1 class="h3">MCL 388.1764l</h1><p>See MCL 18.1364 and MCL 388.1764l.</p>';
    const all = docs({ "388.1764l": found("self"), "18.1364": found("aaa111") });
    const bySection = linkMclReferencesInHtml(heading, all, { sectionNumber: "388.1764L" });
    assert.equal(countLinks(bySection), 1);
    assert.ok(bySection.includes("<h1 class=\"h3\">MCL 388.1764l</h1>"));
    const byRecord = linkMclReferencesInHtml(heading, all, { docId: "self" });
    assert.equal(countLinks(byRecord), 1);
  });

  it("does not touch tags, attributes, existing links, scripts or comments", () => {
    const html =
      '<p title="MCL 18.1364"><a href="https://legislature.mi.gov/x?MCL 18.1364">MCL 18.1364</a>' +
      "<!-- MCL 18.1364 --><script>var s = 'MCL 18.1364';</script><style>/* MCL 18.1364 */</style></p>";
    assert.equal(linkMclReferencesInHtml(html, BOTH), html);
  });

  it("links after a closed link and inside other inline tags", () => {
    const html = '<p><a href="/x">other</a> MCL 18.1364 <i>and MCL 18.1364a</i></p>';
    const linked = linkMclReferencesInHtml(html, BOTH);
    assert.equal(countLinks(linked), 2);
    assert.ok(linked.startsWith('<p><a href="/x">other</a> <a class="mcl-xref '));
  });

  it("finds a reference written with a non-breaking space or a section sign entity", () => {
    const html = "<p>MCL&nbsp;18.1364 and MCL &sect; 18.1364a</p>";
    const linked = linkMclReferencesInHtml(html, BOTH);
    assert.equal(countLinks(linked), 2);
    assert.ok(linked.includes(">MCL&nbsp;18.1364</a>"), linked);
    assert.ok(linked.includes(">MCL &sect; 18.1364a</a>"), linked);
    assert.equal(strip(linked), strip(html));
  });

  it("links a range whose join is written as a dash or ampersand entity", () => {
    for (const join of ["&ndash;", "&#8211;", "&mdash;", "&amp;"]) {
      const html = `<p>MCL 18.1364 ${join} 18.1365</p>`;
      const list = docs({ "18.1364": found("a1"), "18.1365": found("a2") });
      const linked = linkMclReferencesInHtml(html, list);
      assert.equal(countLinks(linked), 2, join);
      assert.equal(strip(linked), strip(html), join);
    }
  });

  it("links a list that repeats MCL and a range end", () => {
    const list = docs({ "18.1364": found("a1"), "18.1365": found("a2"), "18.1366": found("a3") });
    const linked = linkMclReferencesInHtml("<p>MCL 18.1364; MCL 18.1365 to .1366</p>", list);
    assert.equal(countLinks(linked), 3);
    assert.match(linked, />MCL 18\.1365<\/a> to <a[^>]*>\.1366<\/a>/);
  });

  it("is the input itself when there is nothing to link", () => {
    assert.equal(linkMclReferencesInHtml("<p>No citation.</p>", BOTH), "<p>No citation.</p>");
    assert.equal(linkMclReferencesInHtml("", BOTH), "");
    assert.equal(linkMclReferencesInHtml(SENTENCE, docs({})), SENTENCE);
  });

  it("never lets a record id add markup", () => {
    const hostile = docs({ "18.1364": { docId: 'a"><img src=x onerror=1>', docIds: new Set() } });
    assert.equal(linkMclReferencesInHtml(SENTENCE, hostile), SENTENCE);
  });
});

describe("mclSectionsInHtml (PIP-1381)", () => {
  it("lists each cited section once, in order", () => {
    assert.deepEqual(mclSectionsInHtml(`${SENTENCE}<p>MCL 18.1364 again, MCL 388.1764L</p>`), [
      "18.1364",
      "18.1364a",
      "388.1764l",
    ]);
  });

  it("ignores attributes, links, scripts and entities-only text", () => {
    assert.deepEqual(
      mclSectionsInHtml('<a href="/x">MCL 1.111</a><p title="MCL 2.222">x</p><script>MCL 3.333</script>'),
      []
    );
    assert.deepEqual(mclSectionsInHtml("<p>MCL&nbsp;4.444</p>"), ["4.444"]);
  });

  it("is empty for a document that cites no section", () => {
    assert.deepEqual(mclSectionsInHtml("<p>Nothing.</p>"), []);
    assert.deepEqual(mclSectionsInHtml(""), []);
  });
});

describe("splitMclReaderText (PIP-1381)", () => {
  it("cuts plain text into runs that join back to the text", () => {
    const text = "Under MCL 18.1364 and 18.1364a, an item is listed.";
    const runs = splitMclReaderText(text, BOTH);
    assert.equal(runs.map((run) => run.text).join(""), text);
    assert.deepEqual(
      runs.filter((run) => run.section).map((run) => [run.text, run.section, run.docId]),
      [
        ["MCL 18.1364", "18.1364", "aaa111"],
        ["18.1364a", "18.1364a", "bbb222"],
      ]
    );
  });

  it("gives a missing section no record", () => {
    const runs = splitMclReaderText("See MCL 18.9999.", docs({ "18.9999": null }));
    assert.deepEqual(runs.filter((run) => run.section), [{ text: "MCL 18.9999", section: "18.9999", docId: null }]);
  });

  it("is one plain run when nothing is linked", () => {
    assert.deepEqual(splitMclReaderText("Plain 18.1364 text", BOTH), [{ text: "Plain 18.1364 text" }]);
    assert.deepEqual(splitMclReaderText("", BOTH), []);
  });
});

describe("plain text reads entities like HTML does (PIP-1381)", () => {
  const RANGE = docs({ "18.1364": found("aaa111"), "18.1365": found("ccc333") });

  it("links both sections of a range joined by &amp; or an en dash entity", () => {
    for (const text of ["MCL 18.1364 &amp; 18.1365", "MCL 18.1364&ndash;18.1365", "MCL 18.1364 &#8211; 18.1365"]) {
      const runs = splitMclReaderText(text, RANGE);
      assert.equal(runs.map((run) => run.text).join(""), text, text);
      assert.deepEqual(runs.filter((run) => run.section).map((run) => run.section), ["18.1364", "18.1365"], text);
    }
  });

  it("looks up the same sections the runs link", () => {
    assert.deepEqual(mclSectionsInPlainText("MCL 18.1364 &amp; 18.1365"), ["18.1364", "18.1365"]);
    assert.deepEqual(mclSectionsInPlainText("MCL&nbsp;18.1364"), ["18.1364"]);
    assert.deepEqual(mclSectionsInPlainText("No citation"), []);
  });
});

describe("known limit: a citation broken up by a tag (PIP-1381)", () => {
  it("links the section before the tag and leaves the one after it as text", () => {
    // Not seen in the statutes checked (citations sit in plain paragraph text).
    // The second section stays readable text, never a wrong link.
    const html = "<p>MCL 18.1364 <em>and</em> 18.1364a</p>";
    const linked = linkMclReferencesInHtml(html, BOTH);
    assert.match(linked, /<a [^>]*>MCL 18\.1364<\/a> <em>and<\/em> 18\.1364a<\/p>$/);
    assert.equal(strip(linked), strip(html));
  });
});

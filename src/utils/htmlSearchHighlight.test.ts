import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findSearchMatches, highlightHtml } from "./htmlSearchHighlight.ts";

const marks = (html: string) => [...html.matchAll(/<mark data-search-match="(\d+)" class="([^"]+)">([^<]*)<\/mark>/g)];
const strip = (html: string) => html.replace(/<[^>]*>/g, "");

describe("highlightHtml (PIP-1381)", () => {
  it("marks each occurrence and counts them", () => {
    const { html, count } = highlightHtml("<p>One cat, two Cats.</p>", "cat", 0);
    assert.equal(count, 2);
    assert.deepEqual(marks(html).map((m) => m[3]), ["cat", "Cat"]);
  });

  it("marks the current match differently", () => {
    const { html } = highlightHtml("<p>a a a</p>", "a", 1);
    assert.deepEqual(marks(html).map((m) => m[2]), ["bg-yellow-200", "bg-amber-400", "bg-yellow-200"]);
  });

  it("finds a phrase that runs through links", () => {
    const html = '<p>See <a href="/r/1">MCL 18.1364</a> and <a href="/r/2">18.1364a</a>, then more.</p>';
    const result = highlightHtml(html, "MCL 18.1364 and 18.1364a", 0);
    assert.equal(result.count, 1);
    assert.deepEqual(marks(result.html).map((m) => [m[1], m[3]]), [["0", "MCL 18.1364"], ["0", " and "], ["0", "18.1364a"]]);
    assert.equal(strip(result.html), strip(html));
  });

  it("keeps the tags well formed when a match crosses them", () => {
    const html = "<p>fo<b>o</b>d</p>";
    const { html: out, count } = highlightHtml(html, "food", 0);
    assert.equal(count, 1);
    assert.equal(
      out,
      '<p><mark data-search-match="0" class="bg-amber-400">fo</mark><b><mark data-search-match="0" class="bg-amber-400">o</mark></b><mark data-search-match="0" class="bg-amber-400">d</mark></p>'
    );
  });

  it("does not match across paragraphs, headings, cells or line breaks", () => {
    for (const html of [
      "<p>end</p><p>start</p>",
      "<h1>end</h1>start",
      "<td>end</td><td>start</td>",
      "end<br>start",
      "<div>end</div> <div>start</div>",
    ]) {
      assert.equal(highlightHtml(html, "endstart", 0).count, 0, html);
      assert.equal(highlightHtml(html, "end start", 0).count, 0, html);
    }
  });

  it("matches the same words a person sees, tags aside", () => {
    const html = '<p>MCL <a href="/x">18.1364</a> and 18.1364a</p>';
    assert.equal(highlightHtml(html, "18.1364", 0).count, 2);
  });

  it("does not search tags, attributes, comments, scripts or styles", () => {
    const html = '<p class="cat" title="cat"><!-- cat --><script>var cat;</script><style>.cat{}</style>dog</p>';
    const result = highlightHtml(html, "cat", 0);
    assert.equal(result.count, 0);
    assert.equal(result.html, html);
  });

  it("treats the query as text, not as a pattern", () => {
    assert.equal(highlightHtml("<p>a.b a+b (x)</p>", "a.b", 0).count, 1);
    assert.equal(highlightHtml("<p>a.b a+b (x)</p>", "a+b", 0).count, 1);
    assert.equal(highlightHtml("<p>a.b a+b (x)</p>", "(x)", 0).count, 1);
  });

  it("returns the input when there is no query or no text", () => {
    assert.deepEqual(highlightHtml("<p>x</p>", "", 0), { html: "<p>x</p>", count: 0 });
    assert.deepEqual(highlightHtml("", "x", 0), { html: "", count: 0 });
  });

  it("numbers matches across blocks in reading order", () => {
    const { html, count } = highlightHtml("<p>x</p><p>x <i>x</i></p>", "x", 0);
    assert.equal(count, 3);
    assert.deepEqual(marks(html).map((m) => m[1]), ["0", "1", "2"]);
  });
});

describe("highlightHtml reads entities as the page shows them (PIP-1381)", () => {
  it("finds a typed space where the page has a non-breaking space", () => {
    const { html, count } = highlightHtml("<p>MCL&nbsp;18.1364 and MCL\u00a018.1365</p>", "MCL 18.13", 0);
    assert.equal(count, 2);
    assert.ok(html.includes('class="bg-amber-400">MCL&nbsp;18.13</mark>'), html);
  });

  it("finds an ampersand written as an entity and keeps the entity whole", () => {
    const { html, count } = highlightHtml("<p>R&amp;D and R&#38;D</p>", "R&D", 0);
    assert.equal(count, 2);
    assert.deepEqual(marks(html).map((m) => m[3]), ["R&amp;D", "R&#38;D"]);
  });

  it("never marks inside an entity", () => {
    for (const query of ["nbsp", "amp", "sect", "#160"]) {
      const html = "<p>A&nbsp;B &amp; C &sect; 1 &#160;</p>";
      const result = highlightHtml(html, query, 0);
      assert.equal(result.count, 0, query);
      assert.equal(result.html, html, query);
    }
  });

  it("matches a whole entity at the edge of a match", () => {
    const { html } = highlightHtml("<p>x&nbsp;y</p>", "x ", 0);
    assert.deepEqual(marks(html).map((m) => m[3]), ["x&nbsp;"]);
  });

  it("leaves an entity it does not know as written", () => {
    const { count } = highlightHtml("<p>a &foo; b</p>", "&foo;", 0);
    assert.equal(count, 1);
  });

  it("counts the same matches the page shows across a link with an entity", () => {
    const html = '<p><a href="/r/1">MCL&nbsp;18.1364</a> and <a href="/r/2">18.1364a</a></p>';
    const result = highlightHtml(html, "MCL 18.1364 and 18.1364a", 0);
    assert.equal(result.count, 1);
    assert.equal(result.html.replace(/<\/?mark[^>]*>/g, ""), html);
  });
});

describe("findSearchMatches (PIP-1381)", () => {
  it("gives the position of each match", () => {
    assert.deepEqual(findSearchMatches("Abc abc", "abc"), [
      { start: 0, end: 3 },
      { start: 4, end: 7 },
    ]);
  });

  it("is empty without a query or a text", () => {
    assert.deepEqual(findSearchMatches("abc", ""), []);
    assert.deepEqual(findSearchMatches("", "abc"), []);
  });
});

describe("highlightHtml numbering", () => {
  it("starts at firstNumber, so pieces marked in turn share one sequence", () => {
    const { html, count } = highlightHtml("<p>tax and tax</p>", "tax", 3, 2);
    assert.equal(count, 2);
    assert.match(html, /data-search-match="2"/);
    assert.match(html, /data-search-match="3" class="bg-amber-400"/);
  });

  it("starts at 0 by default", () => {
    assert.match(highlightHtml("<p>tax</p>", "tax", 0).html, /data-search-match="0"/);
  });
});

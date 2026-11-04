import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { htmlParts, parseHtmlTag } from "./htmlParts.ts";

const joined = (html: string) => htmlParts(html).map((part) => part.value).join("");
const kinds = (html: string) => htmlParts(html).map((part) => `${part.kind}:${part.value}`);

describe("htmlParts (PIP-1381)", () => {
  it("splits comments, tags and text, with positions", () => {
    const html = "<p class=\"a\">One <!-- note --><b>two</b></p>";
    const parts = htmlParts(html);
    assert.deepEqual(parts.map((part) => part.kind), ["tag", "text", "comment", "tag", "text", "tag", "tag"]);
    for (const part of parts) assert.equal(html.slice(part.start, part.end), part.value);
  });

  it("does not end a tag at a > inside a quoted attribute", () => {
    const html = '<a title="a > b" href=\'/x?y>1\'>MCL 18.1364</a>';
    assert.deepEqual(kinds(html), [
      'tag:<a title="a > b" href=\'/x?y>1\'>',
      "text:MCL 18.1364",
      "tag:</a>",
    ]);
  });

  it("keeps a < that starts no tag as text, so nothing is lost", () => {
    for (const html of ["a < b", "x <", "1 <2> 3", "a<"]) {
      assert.equal(joined(html), html, html);
    }
    assert.deepEqual(kinds("a < b"), ["text:a ", "text:<", "text: b"]);
  });

  it("falls back to the first > for a tag with an unclosed quote", () => {
    const html = '<p title="oops>text</p>';
    assert.equal(joined(html), html);
    assert.equal(htmlParts(html)[0].value, '<p title="oops>');
  });

  it("reads a tag's name and whether it closes", () => {
    assert.deepEqual(parseHtmlTag("<A href='x'>"), { name: "a", closing: false, selfClosing: false });
    assert.deepEqual(parseHtmlTag("</p>"), { name: "p", closing: true, selfClosing: false });
    assert.deepEqual(parseHtmlTag("<br/>"), { name: "br", closing: false, selfClosing: true });
    assert.equal(parseHtmlTag("<!DOCTYPE html>"), null);
  });
});

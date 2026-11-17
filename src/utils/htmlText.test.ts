import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeEntities, escapeHtml, htmlToText } from "./htmlText.ts";

describe("escapeHtml", () => {
  it("escapes the five characters that matter in content and quoted attributes", () => {
    assert.equal(escapeHtml(`<a href="x">Tom & Jerry's</a>`), "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;");
  });
});

describe("decodeEntities", () => {
  it("reads named, decimal and hex entities as their characters", () => {
    assert.equal(decodeEntities("Jerry&rsquo;s &ldquo;caf&eacute;&rdquo;&hellip; &#8217; &#x2019; &AMP;"), "Jerry’s “café”… ’ ’ &");
  });

  it("reads a non-breaking space as a space and leaves an unknown entity as written", () => {
    assert.equal(decodeEntities("a&nbsp;b &#160; &foo;"), "a b   &foo;");
  });

  it("reads an entity named like an object property as unknown, never as a function", () => {
    for (const name of ["constructor", "toString", "valueOf", "hasOwnProperty", "__proto__", "isPrototypeOf"]) {
      assert.equal(decodeEntities(`x &${name}; y`), `x &${name}; y`, name);
    }
  });

  it("leaves an ampersand that starts no entity", () => {
    assert.equal(decodeEntities("AT&T; Barnes&Noble"), "AT&T; Barnes&Noble");
  });
});

describe("htmlToText", () => {
  it("drops tags, then decodes entities", () => {
    assert.equal(htmlToText('<b>Kelly</b> Cobb<img src=x onerror="alert(1)">'), "Kelly Cobb");
    assert.equal(htmlToText("&lt;b&gt;"), "<b>");
  });
});

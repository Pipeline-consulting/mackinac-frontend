import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeChatMarkdown, stripChatTracking } from "./chatMarkdown.ts";
import { referenceLinks, referencesHtml } from "./chatReferences.ts";

describe("stripChatTracking (PIP-1638)", () => {
  it("removes utm_source=openai and keeps the rest of the address", () => {
    const cases: Array<[string, string]> = [
      ["https://a.org/p?utm_source=openai", "https://a.org/p"],
      ["https://a.org/p?utm_source=openai#part", "https://a.org/p#part"],
      ["https://a.org/p?utm_source=openai&id=2", "https://a.org/p?id=2"],
      ["https://a.org/p?id=2&utm_source=openai", "https://a.org/p?id=2"],
      ["([a.org](https://a.org/p?utm_source=openai))", "([a.org](https://a.org/p))"],
      ["See https://a.org/p?utm_source=openai.", "See https://a.org/p."],
    ];
    for (const [input, expected] of cases) assert.equal(stripChatTracking(input), expected, input);
  });

  it("keeps a source's own tracking values", () => {
    for (const url of ["https://a.org/p?utm_source=newsletter", "https://a.org/p?utm_source=openai.com", "https://a.org/p?utm_medium=email"]) {
      assert.equal(stripChatTracking(url), url);
    }
  });

  it("cleans answer links but leaves code as written", () => {
    const out = sanitizeChatMarkdown("[x](https://a.org/p?utm_source=openai) `https://a.org/p?utm_source=openai`");
    assert.equal(out, "[x](https://a.org/p) `https://a.org/p?utm_source=openai`");
  });
});

describe("the References list under an answer (PIP-1638)", () => {
  it("links the clean address", () => {
    const answer = "See [A](https://a.org/p?utm_source=openai) and [B](https://b.org/q?id=1&utm_source=openai).";
    assert.deepEqual(
      referenceLinks(answer).map((link) => link.url),
      ["https://a.org/p", "https://b.org/q?id=1"]
    );
    assert.ok(!referencesHtml(answer)?.includes("utm_source"));
  });
});

describe("review fixes (PIP-1638)", () => {
  it("leaves a value that only starts with openai, so the path never changes", () => {
    for (const url of ["https://a.org/p?utm_source=openai+x", "https://a.org/p?utm_source=openai;x=1", "https://a.org/p?utm_source=openai:x", "https://a.org/p?utm_source=openai/y", "https://a.org/p?utm_source=openai~1"]) {
      assert.equal(stripChatTracking(url), url);
    }
  });

  it("does not touch the parameter when it is only mentioned in text", () => {
    const text = "Links end with ?utm_source=openai so sites know where the visit came from.";
    assert.equal(stripChatTracking(text), text);
    assert.equal(sanitizeChatMarkdown(text), text);
  });

  it("leaves no stray ? or & behind", () => {
    const cases: Array<[string, string]> = [
      ["https://a.org/p?utm_source=openai&#x", "https://a.org/p#x"],
      ["https://a.org/p?utm_source=openai&", "https://a.org/p"],
      ["https://a.org/p?utm_source=openai&amp;page=2", "https://a.org/p?page=2"],
      ['<a href="https://a.org/p?id=7&amp;utm_source=openai">G</a>', '<a href="https://a.org/p?id=7">G</a>'],
      ["https://a.org/p?a=1&utm_source=openai&b=2", "https://a.org/p?a=1&b=2"],
      ["(see https://a.org/p?utm_source=openai).", "(see https://a.org/p)."],
    ];
    for (const [input, expected] of cases) assert.equal(stripChatTracking(input), expected, input);
  });

  it("cleans a References title that is itself the address", () => {
    const answer = "[https://a.org/p?utm_source=openai](https://a.org/p?utm_source=openai)";
    assert.deepEqual(referenceLinks(answer), [{ title: "https://a.org/p", url: "https://a.org/p" }]);
  });
});

describe("an answer link whose label is its address (PIP-1638)", () => {
  it("cleans the label and the link, with no stray ?", () => {
    const md = "[https://a.org/p?utm_source=openai](https://a.org/p?utm_source=openai)";
    assert.equal(stripChatTracking(md), "[https://a.org/p](https://a.org/p)");
    assert.equal(sanitizeChatMarkdown(md), "[https://a.org/p](https://a.org/p)");
    const withQuery = "[https://a.org/p?utm_source=openai&id=2](https://a.org/p?utm_source=openai&id=2)";
    assert.equal(stripChatTracking(withQuery), "[https://a.org/p?id=2](https://a.org/p?id=2)");
  });
});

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
    const html = referencesHtml(answer);
    assert.equal(typeof html, "string");
    assert.ok(!html!.includes("utm_source"), html!);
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

describe("Botterfly review on #268 (PIP-1638)", () => {
  it("leaves a fragment alone, even when it holds the same text", () => {
    for (const url of [
      "https://a.org/p?x=1#frag&amp;utm_source=openai",
      "https://a.org/p?x=1#frag&utm_source=openai",
      "https://a.org/p#utm_source=openai",
    ]) {
      assert.equal(stripChatTracking(url), url);
    }
    assert.equal(stripChatTracking("https://a.org/p?utm_source=openai#a?&b"), "https://a.org/p#a?&b");
  });

  it("checks fragments per address when one match holds two", () => {
    const md = "[https://a.org/p?utm_source=openai#top](https://a.org/p?utm_source=openai#top)";
    assert.equal(stripChatTracking(md), "[https://a.org/p#top](https://a.org/p#top)");
  });

  it("leaves no empty parameter after repeated separators", () => {
    assert.equal(stripChatTracking("https://a.org/p?utm_source=openai&&b=2"), "https://a.org/p?b=2");
    assert.equal(stripChatTracking("https://a.org/p?a=1&utm_source=openai&&b=2"), "https://a.org/p?a=1&b=2");
    assert.equal(stripChatTracking("https://a.org/p?a=1&utm_source=openai&"), "https://a.org/p?a=1");
  });

  it("cleans a References block that arrives as HTML, and cleaning twice changes nothing", () => {
    // ChatPage strips the References HTML it renders; for a finished answer that
    // HTML is referencesHtml's output, which is already clean.
    const backendHtml = '<a href="https://a.org/p?utm_source=openai">A</a><br><a href="https://b.org/q?id=1&amp;utm_source=openai">B</a>';
    assert.equal(stripChatTracking(backendHtml), '<a href="https://a.org/p">A</a><br><a href="https://b.org/q?id=1">B</a>');
    const answer = "See [A](https://a.org/p?utm_source=openai) and [B](https://b.org/q?id=1&utm_source=openai#x).";
    const html = referencesHtml(answer)!;
    assert.equal(stripChatTracking(html), html);
  });
});

describe("Hassan review on #268 (PIP-1638)", () => {
  it("cleans a bare link followed by emphasis, a table bar, a curly quote or another address", () => {
    const cases: Array<[string, string]> = [
      ["**https://a.org/p?utm_source=openai**", "**https://a.org/p**"],
      ["_https://a.org/p?utm_source=openai_", "_https://a.org/p_"],
      ["| https://a.org/p?utm_source=openai| x |", "| https://a.org/p| x |"],
      ["https://a.org/p?utm_source=openai”", "https://a.org/p”"],
      ["https://a.org/p?utm_source=openai,https://b.org/q", "https://a.org/p,https://b.org/q"],
      ["**https://a.org/p?id=2&utm_source=openai**", "**https://a.org/p?id=2**"],
    ];
    for (const [input, expected] of cases) assert.equal(stripChatTracking(input), expected, input);
  });

  it("still keeps a value that only starts with openai", () => {
    for (const url of ["https://a.org/p?utm_source=openai;x=1", "https://a.org/p?utm_source=openai:x", "https://a.org/p?utm_source=openai/y", "https://a.org/p?utm_source=openai~1", "https://a.org/p?utm_source=openai_x", "https://a.org/p?utm_source=openai.com", "https://a.org/p?utm_source=openai+x"]) {
      assert.equal(stripChatTracking(url), url);
    }
  });

  it("never turns a numeric entity after the parameter into a fragment", () => {
    assert.equal(stripChatTracking("<li>https://a.org/p?utm_source=openai&#39; said</li>"), "<li>https://a.org/p&#39; said</li>");
    assert.equal(stripChatTracking("<li>https://a.org/p?utm_source=openai&#x27; said</li>"), "<li>https://a.org/p&#x27; said</li>");
    assert.equal(stripChatTracking("https://a.org/p?utm_source=openai&#38;b=2"), "https://a.org/p?b=2");
  });

  it("does not read a numeric entity earlier in the address as a fragment", () => {
    assert.equal(
      stripChatTracking('<a href="https://a.org/s?q=O&#39;Brien&amp;utm_source=openai">x</a>'),
      '<a href="https://a.org/s?q=O&#39;Brien">x</a>'
    );
  });

  it("cleans an address that holds an apostrophe, in the answer and in References", () => {
    const md = "[Hobson's choice](https://en.wikipedia.org/wiki/Hobson's_choice?utm_source=openai)";
    assert.equal(stripChatTracking(md), "[Hobson's choice](https://en.wikipedia.org/wiki/Hobson's_choice)");
    assert.deepEqual(referenceLinks(md), [{ title: "Hobson's choice", url: "https://en.wikipedia.org/wiki/Hobson's_choice" }]);
  });

  it("removes the parameter when it appears twice", () => {
    assert.equal(stripChatTracking("https://a.org/p?a=1&utm_source=openai&utm_source=openai"), "https://a.org/p?a=1");
    assert.equal(stripChatTracking("https://a.org/p?utm_source=openai&utm_source=openai&b=2"), "https://a.org/p?b=2");
  });

  it("waits for the end of an address that is still streaming", () => {
    assert.equal(sanitizeChatMarkdown("See https://a.org/p?utm_source=openai", { streaming: true }), "See https://a.org/p?utm_source=openai");
    assert.equal(sanitizeChatMarkdown("See https://a.org/p?utm_source=openai and more", { streaming: true }), "See https://a.org/p and more");
    assert.equal(sanitizeChatMarkdown("See https://a.org/p?utm_source=openai"), "See https://a.org/p");
  });

  it("leaves ~~~ fences and double-backtick spans as written", () => {
    const tilde = "~~~\ncurl https://a.org/p?utm_source=openai\n~~~";
    assert.equal(sanitizeChatMarkdown(tilde), tilde);
    const double = "``curl https://a.org/p?utm_source=openai``";
    assert.equal(sanitizeChatMarkdown(double), double);
    assert.equal(sanitizeChatMarkdown("[x](https://a.org/p?utm_source=openai) ``a ` b``"), "[x](https://a.org/p) ``a ` b``");
  });

  it("keeps a double-escaped ampersand as the parameter name it really is", () => {
    // Decoded once, the query is utm_source=openai&amp;b=2: the next parameter is named "amp;b".
    assert.equal(stripChatTracking("https://a.org/p?utm_source=openai&amp;amp;b=2"), "https://a.org/p?amp;b=2");
  });
});

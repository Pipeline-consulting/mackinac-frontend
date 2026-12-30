import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { cleanTrackingLabel, cleanTrackingUrl, rehypeStripChatTracking, stripTrackingFromHtml } from "./chatTracking.ts";
import { referenceLinks, referencesHtml } from "./chatReferences.ts";

const unescape = (text: string) =>
  text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** The links an answer renders with ChatPage's plugins: [address, text]. */
function renderedLinks(markdown: string): Array<[string, string]> {
  const html = renderToStaticMarkup(
    createElement(ReactMarkdown, { remarkPlugins: [remarkGfm], rehypePlugins: [rehypeRaw, rehypeStripChatTracking] }, markdown)
  );
  return [...html.matchAll(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, text]) => [
    unescape(href),
    unescape(text.replace(/<[^>]+>/g, "")),
  ]);
}

describe("cleanTrackingUrl, on one address (PIP-1638)", () => {
  it("removes utm_source=openai and keeps the rest of the address", () => {
    const cases: Array<[string, string]> = [
      ["https://a.org/p?utm_source=openai", "https://a.org/p"],
      ["https://a.org/p?utm_source=openai#part", "https://a.org/p#part"],
      ["https://a.org/p?utm_source=openai&id=2", "https://a.org/p?id=2"],
      ["https://a.org/p?id=2&utm_source=openai", "https://a.org/p?id=2"],
      ["https://a.org/p?a=1&utm_source=openai&b=2", "https://a.org/p?a=1&b=2"],
      ["https://a.org/p?utm_source=openai&&b=2", "https://a.org/p?b=2"],
      ["https://a.org/p?a=1&utm_source=openai&utm_source=openai", "https://a.org/p?a=1"],
      ["HTTPS://a.org/p?UTM_SOURCE=OpenAI", "HTTPS://a.org/p"],
      ["www.a.org/p?utm_source=openai", "www.a.org/p"],
    ];
    for (const [input, expected] of cases) assert.equal(cleanTrackingUrl(input), expected, input);
  });

  it("splits an address taken from HTML only on real separators", () => {
    assert.equal(cleanTrackingUrl("https://a.org/p?id=1&amp;utm_source=openai"), "https://a.org/p?id=1");
    assert.equal(cleanTrackingUrl("https://a.org/p?utm_source=openai&amp;page=2"), "https://a.org/p?page=2");
    assert.equal(cleanTrackingUrl("https://a.org/p?utm_source=openai&#38;b=2"), "https://a.org/p?b=2");
    // A named or numeric entity is part of a value, never a separator.
    assert.equal(cleanTrackingUrl("https://a.org/s?q=O&#39;Brien&amp;utm_source=openai"), "https://a.org/s?q=O&#39;Brien");
    assert.equal(cleanTrackingUrl("https://a.org/s?q=a&quot;b&utm_source=openai"), "https://a.org/s?q=a&quot;b");
  });

  it("leaves everything else as written", () => {
    for (const url of [
      "https://a.org/p?utm_source=newsletter",
      "https://a.org/p?utm_medium=email",
      "https://a.org/p?utm_source=openai.com",
      "https://a.org/p?utm_source=openai+x",
      "https://a.org/p?utm_source=openai;x=1",
      "https://a.org/p?utm_source=openai”",
      // The fragment is the page's own anchor, a hash route included.
      "https://a.org/p?x=1#frag&utm_source=openai",
      "https://a.org/#/route?utm_source=openai",
      // A parameter of an address inside the query belongs to that address.
      "https://a.org/p?redirect=https://b.org/q?utm_source=openai&x=1",
      "https://a.org/p",
    ]) {
      assert.equal(cleanTrackingUrl(url), url);
    }
  });

  it("cleans a label only when it is the whole address", () => {
    assert.equal(cleanTrackingLabel("https://a.org/p?utm_source=openai"), "https://a.org/p");
    assert.equal(cleanTrackingLabel("See ?utm_source=openai"), "See ?utm_source=openai");
    assert.equal(cleanTrackingLabel("epa.gov"), "epa.gov");
  });
});

describe("links in a rendered answer (PIP-1638)", () => {
  it("cleans markdown links and links labelled with their own address", () => {
    assert.deepEqual(renderedLinks("([epa.gov](https://www.epa.gov/w?utm_source=openai))"), [["https://www.epa.gov/w", "epa.gov"]]);
    assert.deepEqual(
      renderedLinks("[https://a.org/p?utm_source=openai#top](https://a.org/p?utm_source=openai#top)"),
      [["https://a.org/p#top", "https://a.org/p#top"]]
    );
    assert.deepEqual(
      renderedLinks("[Hobson's choice](https://en.wikipedia.org/wiki/Hobson's_choice?utm_source=openai)"),
      [["https://en.wikipedia.org/wiki/Hobson's_choice", "Hobson's choice"]]
    );
  });

  it("cleans a bare address wherever the parser ends the link", () => {
    for (const md of [
      "(See https://a.org/p?utm_source=openai.)",
      "**https://a.org/p?utm_source=openai**",
      "_https://a.org/p?utm_source=openai_",
      "| Link |\n|---|\n| https://a.org/p?utm_source=openai|",
      "&lt;https://a.org/p?utm_source=openai&gt;",
      "HTTPS://a.org/p?utm_source=openai",
    ]) {
      const [[href, text]] = renderedLinks(md);
      assert.ok(!/utm_source/i.test(href) && !/utm_source/i.test(text), `${md} -> ${href} | ${text}`);
    }
    assert.deepEqual(renderedLinks("www.a.org/p?utm_source=openai"), [["http://www.a.org/p", "www.a.org/p"]]);
  });

  it("cleans an HTML anchor in the answer", () => {
    assert.deepEqual(
      renderedLinks('<a href="https://a.org/p?id=7&amp;utm_source=openai">Guide</a>'),
      [["https://a.org/p?id=7", "Guide"]]
    );
  });

  it("leaves the path alone when the parser makes more text part of the address", () => {
    // These links already end in "openai,and", "openai**bold", "openai.[1" or
    // "openai”": removing the parameter would put that text into the path.
    for (const md of [
      "https://a.org/p?utm_source=openai,and",
      "https://a.org/p?utm_source=openai**bold**",
      "https://a.org/p?utm_source=openai.[1]",
      "https://a.org/p?utm_source=openai”",
      "https://a.org/p?utm_source=openai,https://b.org/q",
    ]) {
      const [[href]] = renderedLinks(md);
      assert.ok(href.startsWith("https://a.org/p?utm_source=openai"), `${md} -> ${href}`);
    }
  });

  it("does not touch text that only mentions the parameter, or code", () => {
    assert.deepEqual(renderedLinks("Links end with ?utm_source=openai so sites know."), []);
    assert.deepEqual(renderedLinks("`https://a.org/p?utm_source=openai`"), []);
    assert.deepEqual(renderedLinks("~~~\ncurl https://a.org/p?utm_source=openai\n~~~"), []);
    assert.deepEqual(renderedLinks("    curl https://a.org/p?utm_source=openai"), []);
  });

  it("does not shorten an address still arriving in a stream", () => {
    assert.deepEqual(renderedLinks("See https://a.org/p?utm_source=open"), [["https://a.org/p?utm_source=open", "https://a.org/p?utm_source=open"]]);
  });
});

describe("References (PIP-1638)", () => {
  it("lists the clean address, and the clean title when the title is the address", () => {
    const answer = "See [A](https://a.org/p?utm_source=openai) and [https://b.org/q?id=1&utm_source=openai](https://b.org/q?id=1&utm_source=openai).";
    assert.deepEqual(referenceLinks(answer), [
      { title: "A", url: "https://a.org/p" },
      { title: "https://b.org/q?id=1", url: "https://b.org/q?id=1" },
    ]);
    const html = referencesHtml(answer);
    assert.equal(typeof html, "string");
    assert.ok(!html!.includes("utm_source"), html!);
  });

  it("cleans a References block stored as HTML, anchors only", () => {
    const stored = '<a href="https://a.org/p?id=1&amp;utm_source=openai">https://a.org/p?id=1&amp;utm_source=openai</a><br><a href=\'https://b.org/q?q=O&#x27;Brien&amp;utm_source=openai\'>O&#x27;Brien</a>';
    assert.equal(
      stripTrackingFromHtml(stored),
      '<a href="https://a.org/p?id=1">https://a.org/p?id=1</a><br><a href=\'https://b.org/q?q=O&#x27;Brien\'>O&#x27;Brien</a>'
    );
    // Escaped text is not an anchor: it stays exactly as written.
    for (const text of ["<li>&quot;https://a.org/p?utm_source=openai&quot;</li>", "&lt;https://a.org/p?utm_source=openai&gt;"]) {
      assert.equal(stripTrackingFromHtml(text), text);
    }
    const clean = referencesHtml("See [A](https://a.org/p?utm_source=openai).")!;
    assert.equal(stripTrackingFromHtml(clean), clean);
  });
});

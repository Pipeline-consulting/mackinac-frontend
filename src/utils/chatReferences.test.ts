import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { referenceLinks, referencesHtml } from "./chatReferences.ts";

describe("referencesHtml (PIP-1418)", () => {
  it("lists each link of the answer as an anchor", () => {
    assert.equal(
      referencesHtml("See [OAG 6949](/regulation/abc) and [CapCon](https://www.michigancapitolconnection.com/x)."),
      '<a href="/regulation/abc" target="_blank" rel="noopener noreferrer">OAG 6949</a><br>' +
        '<a href="https://www.michigancapitolconnection.com/x" target="_blank" rel="noopener noreferrer">CapCon</a>'
    );
  });

  it("is null when the answer links to nothing", () => {
    assert.equal(referencesHtml("No links here."), null);
    assert.equal(referencesHtml(""), null);
  });

  it("escapes HTML in the link text, so it cannot add elements", () => {
    const html = referencesHtml("[<img src=x onerror=alert(1)>](https://a.example)");
    assert.ok(html);
    assert.ok(!html.includes("<img"), html);
    assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"), html);
  });

  it("escapes quotes in the address, so it cannot add attributes", () => {
    const html = referencesHtml('[x](https://a.example/"onmouseover="alert(1))');
    assert.ok(html);
    assert.ok(!html.includes('"onmouseover="'), html);
    assert.ok(html.includes("&quot;onmouseover=&quot;"), html);
  });

  it("keeps an ampersand in the address readable as the same URL", () => {
    assert.ok(referencesHtml("[x](/chat?a=1&doc_id=2)")?.includes('href="/chat?a=1&amp;doc_id=2"'));
  });

  it("leaves out a javascript: or data: address", () => {
    assert.equal(referencesHtml("[click](javascript:alert(1))"), null);
    assert.equal(referencesHtml("[click](java\tscript:alert(1)) [ok](/regulation/a)"),
      '<a href="/regulation/a" target="_blank" rel="noopener noreferrer">ok</a>');
    assert.equal(referencesHtml("[img](data:text/html,<script>alert(1)</script>)"), null);
  });
});

describe("referenceLinks (PIP-660)", () => {
  it("lists the same links as referencesHtml, in order, unsafe ones left out", () => {
    const answer = "See [OAG 6949](/regulation/abc), [CapCon](https://www.michigancapitolconnection.com/x) and [bad](javascript:alert(1)).";
    assert.deepEqual(referenceLinks(answer), [
      { title: "OAG 6949", url: "/regulation/abc" },
      { title: "CapCon", url: "https://www.michigancapitolconnection.com/x" },
    ]);
    assert.equal(referenceLinks(answer).length, (referencesHtml(answer) ?? "").split("<br>").length);
    assert.deepEqual(referenceLinks("No links here."), []);
  });

  it("keeps paired parentheses in an address", () => {
    const urls = (text: string) => referenceLinks(text).map(({ url }) => url);
    assert.deepEqual(urls("[Mercury](https://en.wikipedia.org/wiki/Mercury_(planet))."), ["https://en.wikipedia.org/wiki/Mercury_(planet)"]);
    assert.deepEqual(urls("([a](https://x.example/a_(b_(c))) and [d](https://x.example/d))"), ["https://x.example/a_(b_(c))", "https://x.example/d"]);
  });

  it("leaves a link's quoted title and angle brackets out of its address", () => {
    assert.deepEqual(referenceLinks(`[a](https://x.example/a "A title") [b](<https://x.example/b c>)`).map(({ url }) => url), [
      "https://x.example/a",
      "https://x.example/b c",
    ]);
  });

  it("reads the label as it renders, without markdown marks", () => {
    const title = (label: string) => referenceLinks(`[${label}](https://x.example)`)[0].title;
    assert.equal(title("*Smith v. Jones*"), "Smith v. Jones");
    assert.equal(title("**MCL 1.1** and `code`"), "MCL 1.1 and code");
    assert.equal(title("_Act_ on snake_case_name"), "Act on snake_case_name");
    assert.equal(title("2 \\* 3 \\* 4"), "2 * 3 * 4");
    assert.equal(title("Act \\[1\\]"), "Act [1]");
    assert.equal(title("Report [2024]"), "Report [2024]");
    assert.equal(title("2 * 3 * 4"), "2 * 3 * 4");
  });
});

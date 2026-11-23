import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { captureFailureMessage, isSameLink, isSaveableLink, linkMatchKey, projectsWithLink } from "./savedLinks.ts";

describe("isSaveableLink", () => {
  it("saves absolute web addresses only", () => {
    assert.equal(isSaveableLink("https://example.com/a"), true);
    assert.equal(isSaveableLink("http://example.com"), true);
    assert.equal(isSaveableLink("/regulation/abc"), false);
    assert.equal(isSaveableLink("mailto:a@b.com"), false);
    assert.equal(isSaveableLink("javascript:alert(1)"), false);
    assert.equal(isSaveableLink("not a url"), false);
    assert.equal(isSaveableLink(""), false);
    assert.equal(isSaveableLink(undefined), false);
  });
});

describe("linkMatchKey / isSameLink", () => {
  it("treats a trailing slash, host case and fragment as the same page", () => {
    assert.equal(isSameLink("https://example.com/", "https://example.com"), true);
    assert.equal(isSameLink("https://Example.com/a/", "https://example.com/a"), true);
    assert.equal(isSameLink("https://example.com/a#part", "https://example.com/a"), true);
    assert.equal(isSameLink(" https://example.com/a ", "https://example.com/a"), true);
  });

  it("keeps different pages apart", () => {
    assert.equal(isSameLink("https://example.com/a?id=1", "https://example.com/a?id=2"), false);
    assert.equal(isSameLink("https://example.com/a", "https://example.com/b"), false);
    assert.equal(isSameLink("http://example.com/a", "https://example.com/a"), false);
    assert.equal(isSameLink("https://example.com/A", "https://example.com/a"), false);
  });

  it("leaves an unparseable address as written", () => {
    assert.equal(linkMatchKey(" not a url "), "not a url");
  });
});

describe("projectsWithLink", () => {
  const links = [
    { url: "https://example.com/a", projectId: "p1" },
    { url: "https://Example.com/a/", projectId: "p2" },
    { url: "https://example.com/b", projectId: "p1" },
  ];

  it("lists every project holding the page, under any spelling of its address", () => {
    assert.deepEqual([...projectsWithLink(links, "https://example.com/a#top")].sort(), ["p1", "p2"]);
    assert.deepEqual([...projectsWithLink(links, "https://example.com/b")], ["p1"]);
    assert.equal(projectsWithLink(links, "https://example.com/c").size, 0);
  });

  it("follows a new list of saved links", () => {
    const more = [...links, { url: "https://example.com/c", projectId: "p3" }];
    assert.deepEqual([...projectsWithLink(more, "https://example.com/c")], ["p3"]);
    assert.equal(projectsWithLink(links, "https://example.com/c").size, 0);
  });
});

describe("captureFailureMessage", () => {
  it("passes on the renderer's own explanation of a blocked page", () => {
    const body = {
      error: "Failed to archive URL",
      backendStatus: 422,
      backendBody: JSON.stringify({ detail: "That site blocked our request. Try again in a few minutes, or paste the article text." }),
    };
    assert.equal(
      captureFailureMessage(422, body),
      "That site blocked our request. Try again in a few minutes, or paste the article text."
    );
  });

  it("explains other failures in plain words", () => {
    assert.match(captureFailureMessage(502, { error: "Renderer backend unreachable" }), /behind a paywall/);
    assert.match(captureFailureMessage(422, { backendBody: "<html>bad gateway</html>" }), /behind a paywall/);
    assert.match(captureFailureMessage(null, null), /broken, behind a paywall/);
    assert.match(captureFailureMessage(401, {}), /session has expired/);
  });
});

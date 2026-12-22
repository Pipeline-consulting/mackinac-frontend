import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  captureFailureMessage,
  duplicateLinkKey,
  findSavedLink,
  isSameLink,
  isSaveableLink,
  linkMatchKey,
  projectsWithLink,
} from "./savedLinks.ts";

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

describe("duplicateLinkKey", () => {
  const same = (a: string, b: string) => duplicateLinkKey(a) === duplicateLinkKey(b);

  it("ignores the scheme, www., host case, a trailing slash and spaces around the text", () => {
    for (const other of [
      "http://example.com/a",
      "https://www.example.com/a",
      "HTTP://WWW.Example.COM/a/",
      "example.com/a",
      "www.example.com/a",
      "  https://example.com/a  ",
    ]) {
      assert.equal(same("https://example.com/a", other), true, other);
    }
    assert.equal(same("https://example.com/", "example.com"), true);
  });

  it("keeps the query, the #fragment and the path's case", () => {
    assert.equal(same("https://example.com/a?id=1", "https://example.com/a?id=2"), false);
    assert.equal(same("https://www.mackinac.org/S2019-04#labor", "https://www.mackinac.org/S2019-04#regulatory-competition"), false);
    assert.equal(same("https://www.mackinac.org/S2019-04#labor", "https://www.mackinac.org/S2019-04"), false);
    assert.equal(same("https://example.com/a", "https://example.com/A"), false);
    assert.equal(same("https://example.com/a", "https://example.com/b"), false);
    assert.equal(same("https://example.com/a", "https://other.com/a"), false);
  });

  it("compares text that is not a web address as written, in lower case", () => {
    assert.equal(same("New law in Michigan", "new law in michigan "), true);
    assert.equal(same("New law in Michigan", "New law"), false);
    assert.equal(same("mailto:a@example.com", "https://example.com"), false);
    assert.equal(same("example.com:99999/page", "example.com"), false);
    assert.equal(same("", "   "), true);
  });
});

describe("findSavedLink", () => {
  const links = [
    { url: "https://example.com/a", title: "Newer copy", addedAt: "2026-11-25T12:00:00+00:00" },
    { url: "http://www.example.com/a/", title: "Older copy", addedAt: "2026-11-20T12:00:00+00:00" },
    { url: "https://example.com/b", title: "Other", addedAt: "2026-11-01T12:00:00+00:00" },
  ];

  it("finds the earliest-saved copy under any spelling of the address", () => {
    assert.equal(findSavedLink(links, "example.com/a")?.title, "Older copy");
    assert.equal(findSavedLink(links, "https://example.com/b#top"), undefined);
    assert.equal(findSavedLink(links, "https://example.com/c"), undefined);
    assert.equal(findSavedLink([], "https://example.com/a"), undefined);
  });

  it("does not change the list it searches", () => {
    const before = links.map((link) => link.title);
    findSavedLink(links, "https://example.com/a");
    assert.deepEqual(links.map((link) => link.title), before);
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

describe("links saved with utm_source=openai still match the clean link (PIP-1638)", () => {
  it("compares a stored tracked address and the clean one the chat now shows as one link", () => {
    assert.equal(linkMatchKey("https://a.org/p?utm_source=openai"), linkMatchKey("https://a.org/p"));
    assert.equal(linkMatchKey("https://a.org/p?id=2&utm_source=openai#x"), linkMatchKey("https://a.org/p?id=2#x"));
    assert.equal(duplicateLinkKey("https://www.a.org/p?utm_source=openai"), duplicateLinkKey("a.org/p"));
    assert.notEqual(linkMatchKey("https://a.org/p?utm_source=newsletter"), linkMatchKey("https://a.org/p"));
  });
});

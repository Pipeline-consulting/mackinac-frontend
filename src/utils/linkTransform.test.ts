import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeInternalLinks } from "./linkTransform.ts";

describe("normalizeInternalLinks", () => {
  it("keeps a Mackinac Center article as a web link (PIP-660)", () => {
    for (const url of [
      "https://www.mackinac.org/blog/2025/foo",
      "https://mackinac.org/S2024-01?utm_source=openai#part",
      "https://www.mackinac.org/",
      "https://www.mackinac.org/libraryfunding",
      "https://blog.mackinac.org/2025/x",
      "https://www.mackinac.org/regulations/budget",
      "https://www.mackinac.org/documents/report.pdf",
    ]) {
      assert.equal(normalizeInternalLinks(url), url);
    }
  });

  it("makes an app page relative, on the app's hosts and on the public site's", () => {
    assert.equal(normalizeInternalLinks("https://research.mackinac.org/regulation/abc?x=1"), "/regulation/abc?x=1");
    assert.equal(normalizeInternalLinks("https://research.mackinac.org/projects/p1"), "/projects/p1");
    assert.equal(normalizeInternalLinks("http://127.0.0.1:8080/regulation/abc"), "/regulation/abc");
    assert.equal(normalizeInternalLinks("https://www.mackinac.org/regulation/abc"), "/regulation/abc");
    assert.equal(normalizeInternalLinks("https://mackinac.org/document/abc"), "/document/abc");
    assert.equal(normalizeInternalLinks("https://mackinac.org/library"), "/library");
    assert.equal(normalizeInternalLinks("https://blog.mackinac.org/regulation/abc"), "/regulation/abc");
    assert.equal(normalizeInternalLinks("https://staging.research.mackinac.org/projects/p1"), "/projects/p1");
  });

  it("makes a document page relative on any host the answer was made on (PIP-1713)", () => {
    const id = "69d91f52baa9c886b8b1f972";
    const uuid = "3d60c44e-352d-404d-a739-a6fefeeb1f66";
    assert.equal(
      normalizeInternalLinks(`https://staging--mackinac-cen.netlify.app/regulation/${id}`),
      `/regulation/${id}`
    );
    assert.equal(
      normalizeInternalLinks(`https://frontend-new-ui-staging.up.railway.app/regulation/${uuid}?from=chat`),
      `/regulation/${uuid}?from=chat`
    );
    assert.equal(normalizeInternalLinks(`https://old-host.example/document/${id}`), `/document/${id}`);
  });

  it("keeps another site's /regulation/ page that is not an app document", () => {
    for (const url of [
      "https://www.federalregister.gov/regulation/2025-01234",
      "https://www.ecfr.gov/regulation/title-21",
      "https://example.gov/regulation/69d91f52baa9c886b8b1f972/attachment.pdf",
      "https://www.michigan.gov/lara/bureau-list/regulation/rules",
    ]) {
      assert.equal(normalizeInternalLinks(url), url);
    }
  });

  it("keeps a storage file on an app host as written: it is not a page (PIP-1626)", () => {
    const file = "http://127.0.0.1:54331/storage/v1/object/public/chat-attachments/u/a.pdf";
    assert.equal(normalizeInternalLinks(file), file);
  });

  it("leaves other links as written", () => {
    assert.equal(normalizeInternalLinks("https://notmackinac.org.evil.example/p"), "https://notmackinac.org.evil.example/p");
    assert.equal(normalizeInternalLinks("https://www.legislature.mi.gov/x"), "https://www.legislature.mi.gov/x");
    assert.equal(normalizeInternalLinks("/regulation/abc"), "/regulation/abc");
    assert.equal(normalizeInternalLinks(undefined), undefined);
  });
});

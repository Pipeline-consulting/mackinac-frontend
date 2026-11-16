import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mackinacArticleText } from "./mackinacArticleBody.ts";

// What the API sends as an article's top-level `content`.
const summary = (author: string) =>
  `Source: Mackinac Website Publications/Articles:<br><br>\n        Title: Film incentives<br><br>\n        Published: <br><br>\n        Content: x<br><br>\n        By: ${author}`;

describe("mackinacArticleText", () => {
  it("shows the article's own text from raw_data", () => {
    assert.equal(mackinacArticleText("The article text.", summary("nan")), "The article text.");
  });

  it("never shows the API summary, with or without raw_data", () => {
    // No raw_data at all: the document's only content is the summary.
    assert.equal(mackinacArticleText(undefined, summary("nan")), "No content available");
    assert.equal(mackinacArticleText(undefined, summary("N/A")), "No content available");
    // raw_data present but its text empty.
    assert.equal(mackinacArticleText("  ", summary("nan")), "No content available");
  });

  it("uses the top-level content when it is the article's own text", () => {
    assert.equal(mackinacArticleText(undefined, "Plain article body."), "Plain article body.");
    assert.equal(mackinacArticleText("", "Plain article body."), "Plain article body.");
  });

  it("is No content available when there is nothing usable", () => {
    assert.equal(mackinacArticleText(undefined, undefined), "No content available");
    assert.equal(mackinacArticleText(null, 42), "No content available");
  });
});

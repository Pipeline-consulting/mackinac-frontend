import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mackinacArticleText } from "./mackinacArticleBody.ts";

// What the API sends as an article's top-level `content`.
const summary = (author: string) =>
  `Source: Mackinac Website Publications/Articles:<br><br>\n        Title: Film incentives<br><br>\n        Published: <br><br>\n        Content: x<br><br>\n        By: ${author}`;

describe("mackinacArticleText", () => {
  it("shows the article's own text from raw_data", () => {
    assert.equal(mackinacArticleText({ content: "The article text." }, summary("nan")), "The article text.");
  });

  it("with raw_data, never uses the top-level content, however the summary is worded", () => {
    assert.equal(mackinacArticleText({ content: "" }, summary("nan")), "No content available");
    assert.equal(mackinacArticleText({ content: "  " }, "Article: Film incentives — By: nan"), "No content available");
    assert.equal(mackinacArticleText({}, "Anything at all"), "No content available");
  });

  it("without raw_data, uses its own content unless it is shaped like the summary", () => {
    assert.equal(mackinacArticleText(undefined, "Plain article body."), "Plain article body.");
    assert.equal(mackinacArticleText(undefined, summary("nan")), "No content available");
    assert.equal(mackinacArticleText(null, "  Source: Mackinac Center summary"), "No content available");
  });

  it("is No content available when there is nothing usable", () => {
    assert.equal(mackinacArticleText(undefined, undefined), "No content available");
    assert.equal(mackinacArticleText(null, 42), "No content available");
  });

  it("treats pandas's \"nan\" for an empty cell as no text", () => {
    assert.equal(mackinacArticleText({ content: "nan" }, summary("nan")), "No content available");
    assert.equal(mackinacArticleText({ content: " NaN " }, summary("nan")), "No content available");
    assert.equal(mackinacArticleText(undefined, "nan"), "No content available");
    assert.equal(mackinacArticleText({ content: "Nancy wrote this." }, ""), "Nancy wrote this.");
  });
});

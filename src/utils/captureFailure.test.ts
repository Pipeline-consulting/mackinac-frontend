import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { captureFailureMessage } from "./captureFailure.ts";

const renderer = (status: number, backendBody: unknown) => ({
  status,
  body: { error: "Failed to archive URL", backendStatus: status, backendBody },
});

describe("captureFailureMessage", () => {
  it("passes on the renderer's own explanation of a blocked page", () => {
    const detail = "That site blocked our request. Try again in a few minutes, or paste the article text.";
    assert.equal(captureFailureMessage(renderer(422, JSON.stringify({ detail }))), detail);
  });

  it("explains a page the renderer could not capture", () => {
    for (const failure of [
      renderer(502, JSON.stringify({ detail: "Render failed: net::ERR_NAME_NOT_RESOLVED" })),
      renderer(504, "<html>timeout</html>"),
      renderer(422, '{"detail":"cut off'),
      renderer(422, JSON.stringify({ detail: [{ msg: "field required" }] })),
    ]) {
      assert.match(captureFailureMessage(failure), /^This page could not be captured\. It may be broken/);
    }
  });

  it("does not blame the page for a failure of ours", () => {
    for (const failure of [
      { status: 500, body: { error: "Server misconfigured" } },
      { status: 502, body: { error: "Renderer backend unreachable. Please try again." } },
      renderer(500, "Internal Server Error"),
      renderer(403, "Forbidden"),
      { status: 500, body: null },
    ]) {
      assert.match(captureFailureMessage(failure), /^Something went wrong taking the snapshot/);
    }
  });

  it("says when the session expired or the request never arrived", () => {
    assert.match(captureFailureMessage({ status: 401, body: { error: "Unauthorized" } }), /session has expired/);
    assert.match(captureFailureMessage(null), /Check your connection/);
  });
});

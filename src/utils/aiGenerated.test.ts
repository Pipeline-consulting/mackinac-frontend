import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { regenerateFailureMessage } from "./aiGenerated.ts";

describe("regenerateFailureMessage", () => {
  it("names the bill, says the earlier text is unchanged and gives the reason", () => {
    assert.equal(
      regenerateFailureMessage("suggestion", new Error("AI returned an invalid suggestion: bad json"), "HB 4001"),
      "Could not regenerate the suggestion for HB 4001. The previous one is unchanged. (AI returned an invalid suggestion: bad json)"
    );
  });

  it("names the summary", () => {
    assert.equal(
      regenerateFailureMessage("summary", new Error("Failed to generate bill summary"), "SB 385"),
      "Could not regenerate the summary for SB 385. The previous one is unchanged. (Failed to generate bill summary)"
    );
  });

  it("leaves out a bill or a reason it does not have", () => {
    assert.equal(
      regenerateFailureMessage("suggestion", undefined),
      "Could not regenerate the suggestion. The previous one is unchanged."
    );
    assert.equal(
      regenerateFailureMessage("suggestion", new Error(""), "  "),
      "Could not regenerate the suggestion. The previous one is unchanged."
    );
  });
});

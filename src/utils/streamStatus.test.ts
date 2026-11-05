import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  LONG_WAIT_AFTER_S,
  MAX_STREAM_STEPS,
  STILL_WORKING_AFTER_S,
  addStreamStep,
  showsStepUnderText,
  stepLabel,
  stillWorkingHint,
} from "./streamStatus.ts";

describe("stream status steps (PIP-425)", () => {
  it("reads a status as a step without its trailing dots", () => {
    assert.equal(stepLabel("Searching the web..."), "Searching the web");
    assert.equal(stepLabel("  Reviewing   12 results…  "), "Reviewing 12 results");
    assert.equal(stepLabel("Done."), "Done");
    assert.equal(stepLabel("Reading a document. "), "Reading a document");
  });

  it("adds each new step at the end", () => {
    const one = addStreamStep(undefined, "Thinking about how to answer...");
    const two = addStreamStep(one, "Searching the Michigan library...");
    assert.deepEqual(two, ["Thinking about how to answer", "Searching the Michigan library"]);
  });

  it("does not repeat the current step", () => {
    const steps = ["Searching the Michigan library", "Reviewing 3 results"];
    assert.equal(addStreamStep(steps, "Reviewing 3 results..."), steps);
  });

  it("moves a step that comes back to the end, so it is never both done and current", () => {
    const steps = ["Thinking about how to answer", "Looking up a citation", "Reviewing 1 result"];
    assert.deepEqual(addStreamStep(steps, "Looking up a citation..."), [
      "Thinking about how to answer",
      "Reviewing 1 result",
      "Looking up a citation",
    ]);
  });

  it("ignores an empty or non-text status", () => {
    const steps = ["Searching the web"];
    for (const value of ["", "   ", "...", undefined, null, 3, {}]) {
      assert.equal(addStreamStep(steps, value), steps);
    }
    assert.deepEqual(addStreamStep(undefined, ""), []);
  });

  it("keeps only the most recent steps", () => {
    let steps: readonly string[] = [];
    for (let i = 0; i < MAX_STREAM_STEPS + 3; i++) steps = addStreamStep(steps, `Step ${i}...`);
    assert.equal(steps.length, MAX_STREAM_STEPS);
    assert.equal(steps[steps.length - 1], `Step ${MAX_STREAM_STEPS + 2}`);
    assert.equal(steps[0], "Step 3");
  });
});

describe("still working hint (PIP-425)", () => {
  it("says nothing while the wait is short", () => {
    assert.equal(stillWorkingHint(0), null);
    assert.equal(stillWorkingHint(STILL_WORKING_AFTER_S - 1), null);
  });

  it("says it is still working after a while, and more after a long while", () => {
    assert.match(stillWorkingHint(STILL_WORKING_AFTER_S) ?? "", /up to a minute/);
    assert.match(stillWorkingHint(LONG_WAIT_AFTER_S) ?? "", /longer than usual/);
  });

  it("does not mention sources where nothing is searched", () => {
    assert.equal(stillWorkingHint(STILL_WORKING_AFTER_S, false), "Still working.");
    assert.doesNotMatch(stillWorkingHint(LONG_WAIT_AFTER_S, false) ?? "", /source/i);
  });
});

describe("step under the answer's text (PIP-425)", () => {
  const steps = ["Searching the Michigan library"];

  it("shows when a step arrived after the last of the text", () => {
    const text = "Let me look up the statute.";
    assert.equal(showsStepUnderText({ isStreaming: true, streamingAnswer: text, streamSteps: steps, streamStepTextLength: text.length }), true);
  });

  it("hides once more text arrives, when the answer is done, or with no text yet", () => {
    const text = "Let me look up the statute. Under";
    assert.equal(showsStepUnderText({ isStreaming: true, streamingAnswer: text, streamSteps: steps, streamStepTextLength: 27 }), false);
    assert.equal(showsStepUnderText({ isStreaming: false, streamingAnswer: text, streamSteps: steps, streamStepTextLength: text.length }), false);
    assert.equal(showsStepUnderText({ isStreaming: true, streamingAnswer: "", streamSteps: steps, streamStepTextLength: 0 }), false);
    assert.equal(showsStepUnderText({ isStreaming: true, streamingAnswer: text, streamSteps: [], streamStepTextLength: text.length }), false);
  });
});

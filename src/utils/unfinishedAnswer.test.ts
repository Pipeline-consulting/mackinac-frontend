import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CHAT_ERROR_FALLBACK, endUnfinishedAnswer, failStreamingMessage } from "./unfinishedAnswer.ts";
import type { UnfinishedAnswerMessage } from "./unfinishedAnswer.ts";

const streaming = (fields: Omit<UnfinishedAnswerMessage, "isStreaming">): UnfinishedAnswerMessage => ({ ...fields, isStreaming: true });

describe("failStreamingMessage", () => {
  it("keeps the text that arrived and says why", () => {
    const failed = failStreamingMessage(streaming({ content: "", streamingAnswer: "Part" }), "Network down");
    assert.equal(failed.content, "Part");
    assert.equal(failed.streamingAnswer, undefined);
    assert.equal(failed.isStreaming, false);
    assert.equal(failed.failed, true);
    assert.equal(failed.errorText, "Network down");
  });

  it("falls back to the general error", () => {
    assert.equal(failStreamingMessage(streaming({ content: "" })).errorText, CHAT_ERROR_FALLBACK);
  });
});

describe("endUnfinishedAnswer", () => {
  it("fails a first answer, which has no versions", () => {
    const ended = endUnfinishedAnswer(streaming({ content: "", streamingAnswer: "Half" }), "Interrupted");
    assert.equal(ended.failed, true);
    assert.equal(ended.isStreaming, false);
    assert.equal(ended.content, "Half");
    assert.equal(ended.errorText, "Interrupted");
  });

  it("fails the retry of a failed answer, which has only its own version", () => {
    const ended = endUnfinishedAnswer(streaming({
      content: "",
      versions: [{ content: "" }],
      currentVersionIndex: 0,
    }));
    assert.equal(ended.failed, true);
    assert.equal(ended.versions, undefined);
    assert.equal(ended.currentVersionIndex, undefined);
  });

  it("takes a regenerate back to the answer before it", () => {
    const ended = endUnfinishedAnswer(streaming({
      content: "",
      streamingAnswer: "New part",
      streamingReferences: "<a>new ref</a>",
      streamSteps: ["Searching"],
      versions: [
        { content: "Old answer", answer: "Old answer", references: "<a>ref</a>", sources: [1], stopped: true },
        { content: "" },
      ],
      currentVersionIndex: 1,
    }));
    assert.equal(ended.failed, undefined);
    assert.equal(ended.isStreaming, false);
    assert.equal(ended.content, "Old answer");
    assert.equal(ended.references, "<a>ref</a>");
    assert.deepEqual(ended.sources, [1]);
    assert.equal(ended.stopped, true);
    assert.equal(ended.versions?.length, 1);
    assert.equal(ended.currentVersionIndex, 0);
    // The half-written new answer goes too: the bubble shows `streamingAnswer` first.
    assert.equal(ended.streamingAnswer, undefined);
    assert.equal(ended.streamingReferences, undefined);
    assert.equal(ended.streamSteps, undefined);
  });

  it("takes nothing from the abandoned answer when the earlier one has no references or text", () => {
    // The regenerate writes its half-streamed text and references into the message itself.
    const ended = endUnfinishedAnswer(streaming({
      content: "New half",
      answer: "New half",
      references: "<a>new half ref</a>",
      sources: [9],
      streamingAnswer: "New half",
      versions: [
        { content: "", answer: "", references: null, sources: [], stopped: true },
        { content: "New half", answer: "New half", references: "<a>new half ref</a>" },
      ],
      currentVersionIndex: 1,
    }));
    assert.equal(ended.content, "");
    assert.equal(ended.answer, "");
    assert.equal(ended.references, null);
    assert.deepEqual(ended.sources, []);
    assert.equal(ended.stopped, true);
  });
});

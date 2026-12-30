import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { savedAnswerForRetry } from "./savedAnswerForRetry.ts";
import type { ScreenChatMessage, StoredChatMessage } from "./savedAnswerForRetry.ts";

const user = (content: string): StoredChatMessage => ({ role: "user", content });
const assistant = (content: string, stopped = false): StoredChatMessage => ({
  role: "assistant",
  content,
  ...(stopped ? { stopped: true } : {}),
});
const asked = (content: string): ScreenChatMessage => ({ sender: "user", content });
const answered = (content: string, versions?: string[]): ScreenChatMessage => ({
  sender: "ai",
  content,
  ...(versions ? { versions: versions.map((text) => ({ content: text })) } : {}),
});
/** The failed bubble: the text that arrived before the connection broke. */
const failed = (partial = ""): ScreenChatMessage => ({ sender: "ai", content: partial });

describe("saved answer for Try again (PIP-1642)", () => {
  it("returns the answer the server finished after this side lost the end", () => {
    const stored = [user("first"), assistant("One."), user("second"), assistant("Two, in full.")];
    const screen = [asked("first"), answered("One."), asked("second"), failed("Two, in")];
    assert.equal(savedAnswerForRetry(stored, screen, 3), stored[3]);
  });

  it("returns it for the first question of a chat", () => {
    const stored = [user("hello"), assistant("Hi.")];
    assert.equal(savedAnswerForRetry(stored, [asked("hello"), failed()], 1), stored[1]);
  });

  it("matches a question typed with spaces around it, which the server stores trimmed", () => {
    const stored = [user("give me an essay."), assistant("An essay.")];
    assert.equal(savedAnswerForRetry(stored, [asked("give me an essay. \n"), failed()], 1), stored[1]);
  });

  it("asks again when the same text was asked before and this request never arrived", () => {
    const stored = [user("continue"), assistant("FIRST continue answer")];
    const screen = [asked("continue"), answered("FIRST continue answer"), asked("continue"), failed()];
    assert.equal(savedAnswerForRetry(stored, screen, 3), null);
  });

  it("asks again after a regenerate put the server one question ahead", () => {
    // Ask, Regenerate (the server stores the question again), ask the same
    // text, and that request never arrives: 2 questions on both sides.
    const stored = [user("one word"), assistant("Table."), user("one word"), assistant("Sky.")];
    const screen = [asked("one word"), answered("Sky.", ["Table.", "Sky."]), asked("one word"), failed()];
    assert.equal(savedAnswerForRetry(stored, screen, 3), null);
  });

  it("asks again when the saved answer is an earlier version the reader paged away from", () => {
    const stored = [user("one word"), assistant("Table."), user("one word"), assistant("Sky.")];
    const screen = [asked("one word"), answered("Table.", ["Table.", "Sky."]), asked("one word"), failed()];
    assert.equal(savedAnswerForRetry(stored, screen, 3), null);
  });

  it("asks again when the saved answer is already an earlier answer on screen", () => {
    const stored = [user("a"), assistant("Same."), user("b"), assistant("Other."), user("a"), assistant("Same.")];
    const screen = [asked("a"), answered("Same."), asked("b"), answered("Other."), asked("a"), failed()];
    assert.equal(savedAnswerForRetry(stored, screen, 5), null);
  });

  it("asks again when the stored answer was stopped or is empty", () => {
    const screen = [asked("hello"), failed()];
    assert.equal(savedAnswerForRetry([user("hello"), assistant("Part", true)], screen, 1), null);
    assert.equal(savedAnswerForRetry([user("hello"), assistant("  ")], screen, 1), null);
  });

  it("asks again when the stored tail is another question or has no answer", () => {
    const screen = [asked("first"), answered("One."), asked("second"), failed()];
    assert.equal(savedAnswerForRetry([user("first"), assistant("One.")], screen, 3), null);
    assert.equal(
      savedAnswerForRetry([user("first"), assistant("One."), user("second")], screen, 3),
      null,
    );
    assert.equal(savedAnswerForRetry([], screen, 3), null);
  });

  it("asks again when there is no question above the failed answer", () => {
    assert.equal(savedAnswerForRetry([user("hello"), assistant("Hi.")], [failed()], 0), null);
  });
});

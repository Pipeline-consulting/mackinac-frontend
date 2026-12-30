/**
 * "Try again" on a failed chat answer (PIP-1642): whether the server already
 * holds the answer to this attempt, so it can be shown without asking again.
 *
 * The server may have finished and saved the answer after this side lost the
 * connection. Asking again would store the question twice and pay for a
 * second answer. But the stored tail may also be an earlier turn with the same
 * text, when this attempt never reached the server; that one must not be
 * shown as the answer to this attempt.
 */

export interface StoredChatMessage {
  role: string;
  content: string;
  stopped?: boolean;
}

export interface ScreenChatMessage {
  sender: "user" | "ai";
  content: string;
  versions?: ReadonlyArray<{ content: string }>;
}

/**
 * The stored answer to show for the failed message at `failedIndex`, or
 * `null` to ask the question again.
 *
 * It is this attempt's answer only when all of these hold:
 * - the stored conversation ends with this question's text and then a
 *   finished answer (not stopped, not empty);
 * - it holds as many questions as the screen has up to this one. A request
 *   that never arrived leaves the server one question behind;
 * - no earlier answer on screen is that same text, in its current content or
 *   one of its versions. A regenerate stores its question again while the
 *   screen keeps one bubble, which puts the server one question ahead and
 *   cancels the count above; the stale tail is then an answer the reader has
 *   already been shown.
 *
 * Two turns with identical answers are not told apart: the question is asked
 * again, which is the safe direction.
 */
export function savedAnswerForRetry<T extends StoredChatMessage>(
  stored: readonly T[],
  screen: readonly ScreenChatMessage[],
  failedIndex: number,
): T | null {
  let questionIndex = failedIndex - 1;
  while (questionIndex >= 0 && screen[questionIndex].sender !== "user") questionIndex--;
  if (questionIndex < 0) return null;
  const question = screen[questionIndex];

  const last = stored[stored.length - 1];
  const before = stored[stored.length - 2];
  if (
    last?.role !== "assistant" ||
    last.stopped === true ||
    !last.content?.trim() ||
    before?.role !== "user" ||
    // The server stores the question trimmed; the screen keeps it as typed.
    before.content?.trim() !== question.content.trim()
  ) {
    return null;
  }

  const questionsOnScreen = screen
    .slice(0, questionIndex + 1)
    .filter((message) => message.sender === "user").length;
  const questionsStored = stored.filter((message) => message.role === "user").length;
  if (questionsStored !== questionsOnScreen) return null;

  const alreadyShown = screen
    .slice(0, failedIndex)
    .some(
      (message) =>
        message.sender === "ai" &&
        (message.content === last.content ||
          message.versions?.some((version) => version.content === last.content)),
    );
  return alreadyShown ? null : last;
}

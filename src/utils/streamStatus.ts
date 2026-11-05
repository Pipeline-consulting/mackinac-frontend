/**
 * What the chat shows while an answer is on its way (PIP-425).
 *
 * The backend sends a status as each step starts ("Searching the Michigan
 * library...", "Reviewing 12 results..."). The chat keeps the steps in order:
 * the last is the current step, the earlier ones are done. After a while it
 * also says it is still working, so a long search never looks frozen.
 */

/** The most steps kept for one answer; older ones drop off the front. */
export const MAX_STREAM_STEPS = 6;
/** Seconds before the chat says it is still working. */
export const STILL_WORKING_AFTER_S = 15;
/** Seconds before it says the answer is taking longer than usual. */
export const LONG_WAIT_AFTER_S = 60;

const TRAILING_DOTS = /[.…]+\s*$/;

/** A status as one step: single-spaced, without its trailing dots ("...", "…" or "."). */
export function stepLabel(message: string): string {
  return message.replace(/\s+/g, " ").trim().replace(TRAILING_DOTS, "").trim();
}

/**
 * The steps with `message` added as the current one. A status that repeats
 * the current step, or is empty, leaves the steps as they were. A step that
 * comes back (a second search) moves to the end, so no step shows as both
 * done and current.
 */
export function addStreamStep(steps: readonly string[] | undefined, message: unknown): readonly string[] {
  const current = steps ?? [];
  if (typeof message !== "string") return current;
  const label = stepLabel(message);
  if (!label || current[current.length - 1] === label) return current;
  return [...current.filter((step) => step !== label), label].slice(-MAX_STREAM_STEPS);
}

/**
 * The line shown under a long wait, or null while the wait is short.
 * `searching` is false where nothing is searched (a document chat's greeting),
 * so the line does not mention sources.
 */
export function stillWorkingHint(elapsedSeconds: number, searching = true): string | null {
  if (elapsedSeconds >= LONG_WAIT_AFTER_S) {
    return "Still working. This one is taking longer than usual, but it has not stopped.";
  }
  if (elapsedSeconds >= STILL_WORKING_AFTER_S) {
    return searching ? "Still working. Searching sources can take up to a minute." : "Still working.";
  }
  return null;
}

/**
 * Whether the current step shows under an answer's text. The model can write a
 * sentence ("Let me look up the statute.") and then search for a long while; a
 * step that arrived after the last of the text means it is working on that,
 * not writing. `stepTextLength` is the text's length when the step arrived.
 */
export function showsStepUnderText(message: {
  isStreaming?: boolean;
  streamingAnswer?: string;
  streamSteps?: readonly string[];
  streamStepTextLength?: number;
}): boolean {
  const text = message.streamingAnswer ?? "";
  return Boolean(
    message.isStreaming && text && message.streamSteps?.length && message.streamStepTextLength === text.length
  );
}

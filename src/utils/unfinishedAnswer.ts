/**
 * A chat answer that will not finish on this page: its request failed
 * (PIP-1642), or the page was opened again while it was streaming and the
 * stream belongs to the page that is gone (PIP-1665).
 */

export const CHAT_ERROR_FALLBACK = 'An error occurred while processing your message. Please try again.';

export interface AnswerVersion {
  content: string;
  answer?: string;
  references?: string | null;
  sources?: unknown[];
  stopped?: boolean;
}

export interface UnfinishedAnswerMessage {
  content: string;
  answer?: string;
  references?: string | null;
  sources?: unknown[];
  stopped?: boolean;
  isStreaming?: boolean;
  streamingAnswer?: string;
  streamingReferences?: string;
  streamSteps?: readonly string[];
  failed?: boolean;
  errorText?: string;
  versions?: AnswerVersion[];
  currentVersionIndex?: number;
}

/**
 * A streaming answer whose request failed: keep what arrived, say why under
 * it, and offer a retry. The error is not written into the answer itself.
 */
export function failStreamingMessage<T extends UnfinishedAnswerMessage>(msg: T, error?: string): T {
  return {
    ...msg,
    content: msg.streamingAnswer || '',
    streamingAnswer: undefined,
    isStreaming: false,
    failed: true,
    errorText: error || CHAT_ERROR_FALLBACK,
  };
}

/**
 * A regenerate goes back to the answer before it; a first answer, or the
 * retry of a failed one, has no earlier answer and shows the failure.
 */
export function endUnfinishedAnswer<T extends UnfinishedAnswerMessage>(msg: T, error?: string): T {
  // Remove the unfinished version
  const versions = msg.versions?.slice(0, -1) || [];
  const previousIdx = versions.length - 1;
  if (previousIdx < 0) {
    return failStreamingMessage(
      { ...msg, versions: undefined, currentVersionIndex: undefined },
      error
    );
  }

  // All from the earlier answer, never `msg`: the regenerate has written its own
  // half-streamed text and references there, and the earlier answer may have none.
  const previous = versions[previousIdx];
  return {
    ...msg,
    versions,
    currentVersionIndex: previousIdx,
    content: previous.content,
    answer: previous.answer,
    references: previous.references ?? null,
    sources: previous.sources ?? [],
    stopped: previous.stopped,
    isStreaming: false,
    // The bubble shows `streamingAnswer` before `content`: the half-written new
    // answer must go with the rest of it.
    streamingAnswer: undefined,
    streamingReferences: undefined,
    streamSteps: undefined,
  };
}

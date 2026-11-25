/**
 * Why a page could not be captured, for the user (PIP-965).
 *
 * Tested with node:test, so this file imports nothing.
 */

/** The archive-url response to a failed capture: its HTTP status and JSON body. */
export interface CaptureFailure {
  status: number;
  body: unknown;
}

/** The renderer's own explanation ("That site blocked our request…"), when it sent one. */
function rendererDetail(backendBody: unknown): string | null {
  if (typeof backendBody !== "string") return null;
  try {
    const detail = (JSON.parse(backendBody) as { detail?: unknown }).detail;
    return typeof detail === "string" && detail.trim() ? detail.trim() : null;
  } catch {
    return null;
  }
}

/** `failure` is null when there was no response at all. */
export function captureFailureMessage(failure: CaptureFailure | null): string {
  if (!failure) return "The request did not go through. Check your connection and try again.";
  if (failure.status === 401) return "Your session has expired. Sign in again and retry.";
  const body = (failure.body && typeof failure.body === "object" ? failure.body : {}) as Record<string, unknown>;
  if (failure.status === 422) {
    const detail = rendererDetail(body.backendBody);
    if (detail) return detail;
  }
  // The renderer answered, and it is the page it could not capture.
  if ([400, 422, 502, 504].includes(body.backendStatus as number)) {
    return "This page could not be captured. It may be broken, behind a paywall, or blocking automated access.";
  }
  return "Something went wrong taking the snapshot. Try again in a moment, or open the page in a new tab.";
}

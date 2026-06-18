/** Remove tags that can navigate a sandboxed srcDoc iframe to a cross-origin URL. */
export function prepareSnapshotHtml(html: string): string {
  return html.replace(
    /<meta\b[^>]*http-equiv\s*=\s*["']?\s*refresh\b[^>]*>/gi,
    "",
  );
}

/** Avoid SecurityError when an iframe has navigated cross-origin before cleanup. */
export function safeRemoveEventListener(
  target: EventTarget | null | undefined,
  type: string,
  listener: EventListenerOrEventListenerObject,
  options?: boolean | AddEventListenerOptions,
): void {
  try {
    target?.removeEventListener(type, listener, options);
  } catch {
    // Listener is discarded with the frame; nothing to clean up.
  }
}

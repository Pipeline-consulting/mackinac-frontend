const BLOCKED_HREF_PREFIXES = [
  "chrome-error://",
  "about:neterror",
  "about:blocked",
] as const;

const BLOCKED_BODY_SNIPPETS = [
  "refused to connect",
  "isn't available",
  "does not permit this site to be embedded",
  "can't be embedded",
  "can't open the page",
  "doesn't allow itself to be embedded",
  "violates the following content security policy",
] as const;

function readIframeHref(iframe: HTMLIFrameElement): string {
  try {
    return iframe.contentWindow?.location?.href ?? "";
  } catch {
    return "";
  }
}

/** True while the iframe is still on an empty about:blank before navigation settles. */
export function isIframeIntermediateLoad(iframe: HTMLIFrameElement): boolean {
  try {
    const doc = iframe.contentDocument;
    if (!doc) return false;
    const href = readIframeHref(iframe);
    return href === "about:blank" && !(doc.body?.innerText ?? "").trim();
  } catch {
    return false;
  }
}

/**
 * After iframe `onLoad`: cross-origin success → `contentDocument` is null (HTML
 * spec; Chrome, Firefox, Safari). Framing blocked → browser loads a same-origin
 * error page we can read (Chrome `chrome-error://`, Firefox `about:neterror`).
 * Returns false on any throw or ambiguous read so we never false-positive block.
 */
export function isIframeFramingBlocked(iframe: HTMLIFrameElement): boolean {
  try {
    const doc = iframe.contentDocument;
    if (!doc) return false;

    if (isIframeIntermediateLoad(iframe)) return false;

    const href = readIframeHref(iframe);
    if (BLOCKED_HREF_PREFIXES.some((prefix) => href.startsWith(prefix))) {
      return true;
    }

    const text = (doc.body?.innerText ?? doc.title ?? "").toLowerCase();
    return BLOCKED_BODY_SNIPPETS.some((snippet) => text.includes(snippet));
  } catch {
    return false;
  }
}

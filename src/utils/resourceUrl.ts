import { isAppDocumentPath, isAppHost } from "./linkTransform.ts";

/**
 * Helpers for classifying and parsing resource URLs opened in ResourcePanel.
 */

export interface ResourceDocInfo {
  docId: string;
  title: string;
}

export function extractDocIdFromUrl(url: string): ResourceDocInfo | null {
  try {
    const urlObj = new URL(url, window.location.origin);
    const docIdParam = urlObj.searchParams.get("doc_id");
    if (docIdParam) return { docId: docIdParam, title: docIdParam };

    const match = urlObj.pathname.match(/\/(regulation|document)\/([^/]+)/);
    if (match) return { docId: match[2], title: match[2] };
  } catch {
    // Ignore parse errors
  }
  return null;
}

export function isExternalHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/** True when the URL is this app (relative, or the same origin as the page). */
export function isSameOriginUrl(url: string): boolean {
  if (url.startsWith("/") && !url.startsWith("//")) return true;
  try {
    return new URL(url, window.location.origin).origin === window.location.origin;
  } catch {
    return false;
  }
}

/**
 * A page on another website: an http(s) address that is neither this page's
 * origin nor a host that serves the app (PIP-1626). Links to the app's own
 * pages (laws, bills, library documents), also under another host such as
 * production seen from staging, are not websites; nor is a document page on
 * any host, as a saved answer keeps the host it was made on (PIP-1713).
 */
export function isWebsiteUrl(url: string): boolean {
  if (!isExternalHttpUrl(url) || isSameOriginUrl(url)) return false;
  try {
    const parsed = new URL(url);
    return !isAppHost(parsed.hostname) && !isAppDocumentPath(parsed.pathname);
  } catch {
    return false;
  }
}

/** Bill Tracker deep link: `/feed?bill_id=<uuid>`, absolute or relative. */
export function extractBillIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.pathname !== "/feed") return null;
    return parsed.searchParams.get("bill_id");
  } catch {
    return null;
  }
}

export function isLikelyPdfUrl(url: string): boolean {
  try {
    const pathname = new URL(url, window.location.origin).pathname.toLowerCase();
    return pathname.endsWith(".pdf");
  } catch {
    return /\.pdf($|\?)/i.test(url);
  }
}

export function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function titleFromUrl(url: string, fallback?: string): string {
  if (fallback?.trim()) return fallback.trim();
  try {
    const parsed = new URL(url, window.location.origin);
    const lastSegment = parsed.pathname.split("/").filter(Boolean).pop();
    if (lastSegment) {
      return decodeURIComponent(lastSegment).replace(/[-_]+/g, " ");
    }
    return parsed.hostname.replace(/^www\./, "");
  } catch {
    return "Resource";
  }
}

/**
 * The spellings one page's URL is stored under: its path with and without a
 * trailing slash, keeping any query and fragment. A link the browser resolved
 * reads "https://example.com/", while the same page saved from a typed URL
 * reads "https://example.com" (PIP-965).
 */
export function sameUrlVariants(url: string): string[] {
  const trimmed = url.trim();
  if (!trimmed) return [];
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return [trimmed];
  }
  const { origin, pathname, search, hash } = parsed;
  const toggled = pathname.endsWith("/") ? pathname.replace(/\/+$/, "") : `${pathname}/`;
  return [...new Set([trimmed, `${origin}${pathname}${search}${hash}`, `${origin}${toggled}${search}${hash}`])];
}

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
  return url.startsWith("http://") || url.startsWith("https://");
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

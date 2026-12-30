/**
 * Saving a link from a chat answer to a project (PIP-660): which links can be
 * saved, how one is matched against the links a project already has, and the
 * message shown when the page cannot be captured.
 *
 * Tested with node:test, so this file only imports dependency-free modules.
 */
import { cleanTrackingUrl } from "./chatTracking.ts";

/** An absolute http(s) address: a page on the web that a project can save. */
export function isSaveableLink(href: string | null | undefined): href is string {
  if (!href) return false;
  try {
    const url = new URL(href.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * The form two addresses of one page share: protocol and host in lower case,
 * no trailing slash on the path, no fragment. A link the browser resolved
 * ("https://example.com/") and one written by hand ("https://example.com")
 * then count as the same saved link. The query is kept: it can pick a
 * different page.
 */
export function linkMatchKey(href: string): string {
  // A link saved before PIP-1638 kept utm_source=openai; the chat now shows it without.
  const trimmed = cleanTrackingUrl(href.trim());
  try {
    const url = new URL(trimmed);
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.protocol}//${url.host.toLowerCase()}${path}${url.search}`;
  } catch {
    return trimmed;
  }
}

/** Whether `a` and `b` address the same page. */
export function isSameLink(a: string, b: string): boolean {
  return linkMatchKey(a) === linkMatchKey(b);
}

const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
/** "mailto:a@b.com", "javascript:x": a scheme with no "//" (and not a port, as in "example.com:8080"). */
const OTHER_SCHEME = /^[a-z][a-z0-9+.-]*:(?!\/\/|\d)/i;

/**
 * The form two copies of one saved link share (PIP-1618), looser than
 * `linkMatchKey`: "http://", "https://" and no scheme at all, with or without
 * "www.", in any host case and with or without a trailing slash, are one
 * page. The query and the #fragment stay, because both can pick a different
 * page (the Mackinac study chapters "S2019-04#regulatory-competition" and
 * "S2019-04#labor" are two). Text that is not a web address ("New law in
 * Michigan") is compared as written, in lower case. `linkMatchKey` is not
 * changed: the chat bookmark depends on it.
 */
export function duplicateLinkKey(href: string): string {
  const text = cleanTrackingUrl(href.trim());
  try {
    const written = HAS_SCHEME.test(text);
    // Without a scheme, "a@b.com" would read as a login on b.com.
    if (!written && OTHER_SCHEME.test(text)) return text.toLowerCase();
    const url = new URL(written ? text : `https://${text}`);
    const login = !written && (url.username || url.password);
    if (!login && (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".")) {
      const host = url.host.toLowerCase().replace(/^www\./, "");
      return `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${url.hash}`;
    }
  } catch {
    // Not an address: fall through.
  }
  return text.toLowerCase();
}

/** The earliest-saved link in `links` that is the same page as `href`, if any. */
export function findSavedLink<T extends { url: string; addedAt: string }>(
  links: readonly T[],
  href: string
): T | undefined {
  const key = duplicateLinkKey(href);
  const time = (link: T) => {
    const parsed = Date.parse(link.addedAt);
    return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
  };
  return links
    .filter((link) => duplicateLinkKey(link.url) === key)
    .sort((a, b) => time(a) - time(b))[0];
}

type SavedLink = { url: string; projectId: string };

let indexed: { links: readonly SavedLink[]; byKey: Map<string, Set<string>> } | null = null;

/**
 * The projects that already hold `url`, under any spelling of its address.
 * The index is built once per list of saved links (a new list replaces the
 * old one), not once per link on screen: a chat can show many links, and the
 * chat page rebuilds them on every render.
 */
export function projectsWithLink(savedLinks: readonly SavedLink[], url: string): ReadonlySet<string> {
  if (indexed?.links !== savedLinks) {
    const byKey = new Map<string, Set<string>>();
    for (const link of savedLinks) {
      const key = linkMatchKey(link.url);
      const projects = byKey.get(key) ?? new Set<string>();
      projects.add(link.projectId);
      byKey.set(key, projects);
    }
    indexed = { links: savedLinks, byKey };
  }
  return indexed.byKey.get(linkMatchKey(url)) ?? NO_PROJECTS;
}

const NO_PROJECTS: ReadonlySet<string> = new Set();

const GENERIC_CAPTURE_FAILURE = "It may be broken, behind a paywall, or blocking automated access.";

/**
 * Why a page could not be captured, for the user. `status` is the HTTP status
 * of the archive-url call and `body` its JSON (the edge function passes the
 * renderer's own response through as `backendBody`). The renderer's 422
 * already explains itself ("That site blocked our request…"); anything else
 * gets a plain explanation of the likely causes.
 */
export function captureFailureMessage(status: number | null, body: unknown): string {
  if (status === 422 && body && typeof body === "object") {
    const backendBody = (body as { backendBody?: unknown }).backendBody;
    if (typeof backendBody === "string") {
      try {
        const detail = (JSON.parse(backendBody) as { detail?: unknown }).detail;
        if (typeof detail === "string" && detail.trim()) return detail.trim();
      } catch {
        // Not JSON: fall through to the general message.
      }
    }
  }
  if (status === 401 || status === 403) return "Your session has expired. Sign in again and retry.";
  return GENERIC_CAPTURE_FAILURE;
}

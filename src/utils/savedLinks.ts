/**
 * Saving a link from a chat answer to a project (PIP-660): which links can be
 * saved, how one is matched against the links a project already has, and the
 * message shown when the page cannot be captured.
 *
 * Tested with node:test, so this file imports nothing.
 */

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
  const trimmed = href.trim();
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

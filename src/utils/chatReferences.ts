/**
 * The References list under a chat answer: one anchor per markdown link in it.
 *
 * The list is rendered as HTML (dangerouslySetInnerHTML), and both the link text
 * and the address are model output, so they are escaped here. A `javascript:` or
 * `data:` address is left out (PIP-1418).
 *
 * Tested with node:test, so this file only imports dependency-free modules.
 */
import { isSafeHref } from "./chatMarkdown.ts";
import { escapeHtml } from "./htmlText.ts";

const MARKDOWN_LINK = /\[([^\]]+)\]\(([^)]+)\)/g;

/** The References for an answer: each markdown link in it, in order, unsafe addresses left out. */
export function referenceLinks(content: string): { title: string; url: string }[] {
  return [...String(content || "").matchAll(MARKDOWN_LINK)]
    .filter(([, , url]) => isSafeHref(url))
    .map(([, title, url]) => ({ title, url }));
}

/** The References HTML for an answer, or null when it links to nothing. */
export function referencesHtml(content: string): string | null {
  const anchors = referenceLinks(content).map(
    ({ title, url }) =>
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`
  );
  return anchors.length > 0 ? anchors.join("<br>") : null;
}

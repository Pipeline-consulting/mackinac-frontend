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

/**
 * A markdown link. The label may hold escaped or paired brackets. The address
 * may hold paired parentheses (`.../Foo_(bar)`) or be in angle brackets, and a
 * quoted title after it is not part of it.
 */
const MARKDOWN_LINK =
  /\[((?:\\.|[^[\]\\]|\[[^[\]]*\])+)\]\(\s*(?:<([^<>\n]*)>|((?:[^()\s]|\((?:[^()\s]|\([^()\s]*\))*\))+))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g;

const ESCAPED = /\\([!-/:-@[-`{-~])/g;
// Private-use characters, so an escaped `\*` is not read as emphasis.
const HELD = 0xe000;
const HELD_CHARS = new RegExp(`[${String.fromCharCode(HELD + 0x21)}-${String.fromCharCode(HELD + 0x7e)}]`, "g");

/** A link label as it reads once rendered: no emphasis, code or escape marks. */
function labelText(label: string): string {
  const text = label
    .replace(ESCAPED, (_match, char: string) => String.fromCharCode(HELD + char.charCodeAt(0)))
    .replace(/(`+)(.+?)\1/g, "$2")
    .replace(/(\*{1,3}|~~)(\S(?:.*?\S)?)\1/g, "$2")
    .replace(/(^|[^\w])(_{1,3})(\S(?:.*?\S)?)\2(?!\w)/g, "$1$3")
    .replace(HELD_CHARS, (char) => String.fromCharCode(char.charCodeAt(0) - HELD))
    .trim();
  return text || label;
}

/** The References for an answer: each markdown link in it, in order, unsafe addresses left out. */
export function referenceLinks(content: string): { title: string; url: string }[] {
  return [...String(content || "").matchAll(MARKDOWN_LINK)]
    .map(([, label, bracketed, plain]) => ({ title: labelText(label), url: bracketed ?? plain }))
    .filter(({ url }) => url && isSafeHref(url));
}

/** The References HTML for an answer, or null when it links to nothing. */
export function referencesHtml(content: string): string | null {
  const anchors = referenceLinks(content).map(
    ({ title, url }) =>
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`
  );
  return anchors.length > 0 ? anchors.join("<br>") : null;
}

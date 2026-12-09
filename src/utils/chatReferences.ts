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
import { cleanTrackingLabel, cleanTrackingUrl } from "./chatTracking.ts";
import { decodeEntities, escapeHtml } from "./htmlText.ts";

/** A markdown link up to its address. The label may hold escaped or paired brackets. */
const LINK_START = /\[((?:\\.|[^[\]\\]|\[[^[\]]*\])+)\]\(\s*/g;
/** After the address: an optional title, which is not part of it, and the end of the link. */
const LINK_END = /(?:\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\((?:\\.|[^)\\])*\)))?\s*\)/y;

/** How deep an address's parentheses may nest, as in the answer's own parser. */
const MAX_DEPTH = 32;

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

/**
 * Where the link address at `start` ends: after its closing bracket in
 * `<address>`, else at a space or at the `)` that closes the link. Parentheses
 * in the address come in pairs (`.../Foo_(bar)`) or are escaped.
 */
function addressEnd(text: string, start: number): number {
  if (text[start] === "<") {
    const close = /[<>\n]/g;
    close.lastIndex = start + 1;
    const found = close.exec(text);
    return found?.[0] === ">" ? found.index + 1 : -1;
  }
  let depth = 0;
  let i = start;
  for (; i < text.length && !/\s/.test(text[i]); i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === "(" && ++depth > MAX_DEPTH) return -1;
    else if (text[i] === ")" && depth-- === 0) return i;
  }
  return depth === 0 ? Math.min(i, text.length) : -1;
}

/** The References for an answer: each markdown link in it, in order, unsafe addresses left out. */
export function referenceLinks(content: string): { title: string; url: string }[] {
  const text = String(content || "");
  const links: { title: string; url: string }[] = [];
  for (const match of text.matchAll(LINK_START)) {
    const start = match.index + match[0].length;
    const end = addressEnd(text, start);
    if (end <= start) continue;
    LINK_END.lastIndex = end;
    if (!LINK_END.test(text)) continue;
    const address = text.slice(start, end).replace(/^<(.*)>$/, "$1");
    const url = cleanTrackingUrl(decodeEntities(address.replace(ESCAPED, "$1")));
    if (url && isSafeHref(url)) links.push({ title: cleanTrackingLabel(labelText(match[1])), url });
  }
  return links;
}

/** The References HTML for an answer, or null when it links to nothing. */
export function referencesHtml(content: string): string | null {
  const anchors = referenceLinks(content).map(
    ({ title, url }) =>
      `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>`
  );
  return anchors.length > 0 ? anchors.join("<br>") : null;
}

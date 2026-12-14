/**
 * OpenAI web search adds `utm_source=openai` to the pages it cites (PIP-1638).
 * Chat removes it from links as they are shown, saved conversations included.
 *
 * It works on addresses that are already isolated: a parsed link's `href`, a
 * markdown link's destination, an anchor's attribute. Where the address ends
 * is then known, so text around it (punctuation, emphasis, an entity) cannot
 * be mistaken for part of it, and text that only mentions the parameter, or
 * code, is never touched.
 *
 * Only that exact parameter goes. Other utm_* values belong to the source's own
 * address, and a value that only starts with "openai" (`openai.com`) is
 * another value. The fragment is the page's own anchor and is left as written,
 * so a hash-routed address (`/#/route?utm_source=openai`) keeps it too.
 *
 * Tested with node:test, so this file imports nothing.
 */

/**
 * A query separator: `&`, or `&` written as `&amp;`, `&#38;` or `&#x26;` in an
 * address taken from HTML. The `&` that starts any other entity (`&quot;`,
 * `&#39;`) is part of a value, not a separator.
 */
const SEPARATOR = /(&amp;|&#38;|&#x26;|&(?!#?[a-z0-9]+;))/i;
const OPENAI_TRACKING = /^utm_source=openai$/i;

/** Where the fragment starts: the first `#` that is not the `#` of an entity such as `&#39;`. */
function fragmentStart(url: string): number {
  for (let at = url.indexOf("#"); at !== -1; at = url.indexOf("#", at + 1)) {
    if (url[at - 1] !== "&") return at;
  }
  return -1;
}

/** `url` without `utm_source=openai` in its query; unchanged when it has none. */
export function cleanTrackingUrl(url: string): string {
  if (!/utm_source=openai/i.test(url)) return url;
  const hash = fragmentStart(url);
  const beforeHash = hash === -1 ? url : url.slice(0, hash);
  const fragment = hash === -1 ? "" : url.slice(hash);
  const mark = beforeHash.indexOf("?");
  if (mark === -1) return url;

  const parts = beforeHash.slice(mark + 1).split(SEPARATOR);
  const params = [{ separator: "", text: parts[0] }];
  for (let i = 1; i < parts.length; i += 2) params.push({ separator: parts[i], text: parts[i + 1] });
  if (!params.some((param) => OPENAI_TRACKING.test(param.text))) return url;

  // Empty parameters ("&&") go too, once the query is being rewritten.
  const kept = params.filter((param) => param.text && !OPENAI_TRACKING.test(param.text));
  const query = kept.map((param, i) => (i === 0 ? "" : param.separator) + param.text).join("");
  return beforeHash.slice(0, mark) + (query ? `?${query}` : "") + fragment;
}

/** Text that is a whole web address, as an autolink or a link labelled with its own address shows. */
const WHOLE_ADDRESS = /^(?:https?:\/\/|www\.)\S+$/i;

/** Link text with the parameter removed when the text is the address itself. */
export function cleanTrackingLabel(label: string): string {
  const trimmed = label.trim();
  return WHOLE_ADDRESS.test(trimmed) ? label.replace(trimmed, () => cleanTrackingUrl(trimmed)) : label;
}

interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

function cleanLinks(node: HastNode): void {
  if (node.type === "element" && node.tagName === "a" && typeof node.properties?.href === "string") {
    node.properties.href = cleanTrackingUrl(node.properties.href);
    for (const child of node.children ?? []) {
      if (child.type === "text" && typeof child.value === "string") child.value = cleanTrackingLabel(child.value);
    }
  }
  node.children?.forEach(cleanLinks);
}

/**
 * rehype plugin for chat answers: every link the answer renders (a markdown
 * link, an autolinked address, an HTML anchor) loses `utm_source=openai`, in
 * its address and in its text when that is the address.
 */
export function rehypeStripChatTracking() {
  return (tree: HastNode) => cleanLinks(tree);
}

const ANCHOR = /(<a\b[^>]*?\bhref\s*=\s*)(["'])([^"']*)\2([^>]*>)([^<]*)(<\/a>)?/gi;

/**
 * The same for a References block stored as HTML, which is rendered without
 * going through the markdown pipeline: each anchor's `href`, and its text when
 * that is the address. Text outside anchors is left as written.
 */
export function stripTrackingFromHtml(html: string): string {
  if (!/utm_source=openai/i.test(html)) return html;
  return html.replace(
    ANCHOR,
    (_match, open: string, quote: string, href: string, rest: string, text: string, close = "") =>
      `${open}${quote}${cleanTrackingUrl(href)}${quote}${rest}${cleanTrackingLabel(text)}${close}`
  );
}

/**
 * What leaves the app when a chat response is copied (PIP-1399).
 *
 * The rendered answer links to documents with app-relative paths that carry the
 * conversation id (`/regulation/<id>?conversation=<id>&from=chat`). Copied
 * as is, those paths leak into the paste, and outside the app they point
 * nowhere (Chrome blanks a relative href when it sanitizes pasted HTML).
 * Everything here turns them into plain absolute links, or into numbered
 * footnotes for "Copy with sources".
 *
 * The pure helpers are tested with node:test, so this file only imports
 * other dependency-free modules.
 */
import { isStorageOrSignedUrl } from "./chatMarkdown.ts";
import { INTERNAL_DOMAINS } from "./linkTransform.ts";

/** Query params the chat adds to its own links; they mean nothing outside the app. */
const APP_ONLY_PARAMS = ["conversation"];

export interface CopyPayload {
  html: string;
  text: string;
}

export interface CopySource {
  n: number;
  url: string;
  label: string;
}

function isInternalHost(hostname: string, appHostname: string): boolean {
  return (
    hostname === appHostname ||
    INTERNAL_DOMAINS.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`)
    )
  );
}

/**
 * The link as it should read after being pasted: absolute (resolved against
 * `base`, the page's own URL), without the conversation id or `from=chat`.
 * `null` means "not a link worth keeping" (`javascript:`, a malformed value,
 * or a signed storage URL, whose token would be handed out and then expire),
 * so only its text is copied. In-page `#fragment` links, `mailto:` and `tel:`
 * are kept as written.
 */
export function copyableUrl(
  href: string | null | undefined,
  base: string
): string | null {
  const raw = href?.trim();
  if (!raw) return null;
  if (raw.startsWith("#")) return raw;
  let url: URL;
  let app: URL;
  try {
    app = new URL(base);
    url = new URL(raw, app);
  } catch {
    return null;
  }
  if (url.protocol === "mailto:" || url.protocol === "tel:") return raw;
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (isStorageOrSignedUrl(url.toString())) return null;

  if (isInternalHost(url.hostname, app.hostname)) {
    for (const param of APP_ONLY_PARAMS) url.searchParams.delete(param);
    if (url.searchParams.get("from") === "chat") url.searchParams.delete("from");
  }
  return url.toString();
}

/**
 * Footnote numbers in order of first appearance. A source cited twice keeps
 * one number; its label is the first one used for it.
 */
export function numberSources(
  links: ReadonlyArray<{ url: string; label: string }>
): { numbers: number[]; sources: CopySource[] } {
  const sources: CopySource[] = [];
  const byUrl = new Map<string, number>();
  const numbers = links.map(({ url, label }) => {
    const existing = byUrl.get(url);
    if (existing !== undefined) return existing;
    const n = sources.length + 1;
    byUrl.set(url, n);
    sources.push({ n, url, label: label.trim() || url });
    return n;
  });
  return { numbers, sources };
}

/** Attributes that only matter on screen or to the app, never in a paste. */
function isPresentationAttribute(name: string): boolean {
  return (
    name === "class" ||
    name === "style" ||
    name === "target" ||
    name === "rel" ||
    name === "title" ||
    name.startsWith("data-") ||
    name.startsWith("aria-") ||
    name.startsWith("on")
  );
}

const BOLD_TAGS = new Set(["H1", "H2", "H3", "H4", "H5", "H6", "STRONG", "B", "TH"]);
const TEXT_BLOCK_TAGS = new Set(["DIV", "P", "LI", "TD", "BLOCKQUOTE", "DD", "DT"]);

/**
 * With every style stripped, the paste target picks the weight, and Gmail has
 * made a whole pasted answer bold after a heading. So say it outright: bold
 * where the answer is bold, normal on the blocks of text. Only blocks get the
 * normal weight, so a link inside bold text still inherits the bold.
 */
function setFontWeights(container: HTMLElement) {
  container.querySelectorAll<HTMLElement>("*").forEach((el) => {
    if (BOLD_TAGS.has(el.tagName)) el.style.fontWeight = "700";
    else if (TEXT_BLOCK_TAGS.has(el.tagName)) el.style.fontWeight = "400";
  });
}

/**
 * A table with its styles stripped has no borders, so Word and Gmail show its
 * cells as loose lines of text (Apple Notes draws a grid of its own). Give
 * every table a plain grid outright, as with the font weights.
 */
function setTableBorders(container: HTMLElement) {
  container.querySelectorAll<HTMLElement>("table").forEach((table) => {
    // The attribute is for clients that ignore CSS borders on tables.
    table.setAttribute("border", "1");
    table.style.borderCollapse = "collapse";
  });
  container.querySelectorAll<HTMLElement>("th, td").forEach((cell) => {
    cell.style.border = "1px solid #a6a6a6";
    cell.style.padding = "4px 8px";
    cell.style.verticalAlign = "top";
    if (cell.tagName === "TH") cell.style.textAlign = "left";
  });
}

function unwrap(el: Element) {
  el.replaceWith(...Array.from(el.childNodes));
}

/**
 * Bullets and numbers are list markers, which `innerText` leaves out, so write
 * them into the text. Only used on the copy that becomes `text/plain`.
 */
function addListMarkers(root: HTMLElement) {
  root.querySelectorAll("li").forEach((li) => {
    const list = li.parentElement;
    let marker = "• ";
    if (list?.tagName === "OL") {
      // A list split by a paragraph continues with <ol start="4">.
      const start = Number.parseInt(list.getAttribute("start") ?? "", 10);
      const index = Array.from(list.children).filter((c) => c.tagName === "LI").indexOf(li);
      marker = `${(Number.isFinite(start) ? start : 1) + index}. `;
    }
    // In a loose list the item's text sits in a <p>; a marker in front of that
    // block would land on a line of its own.
    // Markdown output puts a newline text node before that <p>, so skip blank text.
    const first = Array.from(li.childNodes).find(
      (node) => node.nodeType !== Node.TEXT_NODE || node.textContent?.trim()
    );
    const target = first instanceof HTMLElement && first.tagName === "P" ? first : li;
    target.prepend(document.createTextNode(marker));
  });
}

function plainTextOf(root: HTMLElement): string {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-99999px;top:0;width:800px;";
  const copy = root.cloneNode(true) as HTMLElement;
  addListMarkers(copy);
  host.appendChild(copy);
  document.body.appendChild(host);
  try {
    return host.innerText.replace(/\n{3,}/g, "\n\n").trim();
  } finally {
    host.remove();
  }
}

/**
 * Clean `text/html` and `text/plain` for copied content.
 *
 * `html` keeps real hyperlinks with absolute URLs. `text` is the readable
 * answer with link labels only; pass `plainText` when the caller already has
 * it (a native selection copy), otherwise it is read from the rendered copy.
 * With `withSources`, each link gets a footnote number, and the URLs are
 * listed under "Sources" in both formats (`plainText` is for the plain copy
 * and does not carry the footnote numbers).
 */
export function buildCopyPayload(
  source: Node,
  options: { base: string; withSources?: boolean; plainText?: string }
): CopyPayload {
  const container = document.createElement("div");
  // A selection arrives as a fragment that is already a copy; a rendered
  // message is live DOM and must not be changed.
  container.appendChild(
    source instanceof DocumentFragment ? source : source.cloneNode(true)
  );

  // Controls inside the answer, such as a table's download menu (PIP-290).
  container.querySelectorAll("[data-copy-ignore]").forEach((el) => el.remove());

  // The user's own highlights and search hits are for them, not for whoever
  // gets the paste (a bare <mark> pastes with a yellow background).
  container
    .querySelectorAll("mark[data-highlight-id], mark[data-search-match]")
    .forEach(unwrap);

  container.querySelectorAll("*").forEach((el) => {
    for (const name of el.getAttributeNames()) {
      if (isPresentationAttribute(name)) el.removeAttribute(name);
    }
  });

  container.querySelectorAll("img").forEach((el) => {
    const src = copyableUrl(el.getAttribute("src"), options.base);
    if (src && !src.startsWith("#")) el.setAttribute("src", src);
    else el.remove();
  });

  const links: Array<{ el: HTMLAnchorElement; url: string; label: string }> = [];
  container.querySelectorAll("a").forEach((el) => {
    const url = copyableUrl(el.getAttribute("href"), options.base);
    if (!url) {
      unwrap(el);
      return;
    }
    el.setAttribute("href", url);
    // In-page anchors mean nothing in a source list.
    if (url.startsWith("#")) return;
    links.push({ el, url, label: el.textContent ?? "" });
  });

  let sources: CopySource[] = [];
  if (options.withSources && links.length > 0) {
    const numbered = numberSources(links);
    sources = numbered.sources;
    links.forEach(({ el }, index) => {
      const marker = document.createElement("sup");
      marker.textContent = `[${numbered.numbers[index]}]`;
      el.after(marker);
    });
  }

  // Read before the footnotes are added: the list is written out by hand below,
  // one source per line, rather than left to however the browser spaces blocks.
  let text = options.plainText ?? plainTextOf(container);

  if (sources.length > 0) {
    const heading = document.createElement("p");
    const strong = document.createElement("strong");
    strong.textContent = "Sources";
    heading.appendChild(strong);
    container.appendChild(heading);
    for (const { n, url, label } of sources) {
      const line = document.createElement("div");
      const anchor = document.createElement("a");
      anchor.setAttribute("href", url);
      anchor.textContent = url;
      line.append(`[${n}] ${label} — `, anchor);
      container.appendChild(line);
    }
    text += `\n\nSources\n${sources.map(({ n, url, label }) => `[${n}] ${label} — ${url}`).join("\n")}`;
  }

  setFontWeights(container);
  setTableBorders(container);
  return { html: container.innerHTML, text };
}

/** Whether this browser takes an HTML clipboard item, decided before writing. */
function supportsRichClipboard(): boolean {
  if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  const supports = (ClipboardItem as unknown as { supports?: (type: string) => boolean })
    .supports;
  return typeof supports === "function" ? supports.call(ClipboardItem, "text/html") : true;
}

/**
 * Put both formats on the clipboard. Browsers without rich clipboard support
 * get the plain text, so a copy never fails for lack of HTML. The choice is
 * made up front: a fallback after a rejected rich write runs outside the
 * click, which Safari refuses.
 */
export async function writeToClipboard({ html, text }: CopyPayload): Promise<void> {
  if (supportsRichClipboard()) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      // Fall through: some browsers refuse rich items but accept text.
    }
  }
  await navigator.clipboard.writeText(text);
}

/**
 * Copy a rendered chat response from the message the control sits in. The
 * message marks itself with `data-copy-scope`, and its text with
 * `data-copy-root`. Returns false when there is nothing rendered to copy.
 */
export function copyRenderedMessage(
  from: HTMLElement,
  options: { withSources?: boolean } = {}
): Promise<boolean> {
  const root = from
    .closest("[data-copy-scope]")
    ?.querySelector("[data-copy-root]");
  if (!root) return Promise.resolve(false);
  // Built before the first await: Safari only accepts a clipboard write that
  // starts inside the click.
  const payload = buildCopyPayload(root, {
    base: document.baseURI,
    withSources: options.withSources,
  });
  return writeToClipboard(payload).then(() => true);
}

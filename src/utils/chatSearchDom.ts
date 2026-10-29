/**
 * The DOM side of find-in-conversation (PIP-1419): read the chat's text, turn
 * matches into Ranges, paint them and scroll to one.
 *
 * Matches are painted with the CSS Custom Highlight API, not by wrapping text in
 * <mark>. The answers are React-rendered Markdown and the chat's own user
 * highlights already rewrite their text nodes; extra wrappers would be torn out
 * by the next render and slow a 50-turn chat down. A Range paints with no DOM
 * change at all.
 */
import { findHits, type SearchSegment } from "./chatSearch.ts";

/** Marks the elements whose text is searched: each question and each answer (set in ChatPage). */
const SEARCH_TEXT_ATTR = "data-chat-search-text";

const ALL_MATCHES = "chat-search";
const CURRENT_MATCH = "chat-search-current";

const BLOCK_SELECTOR =
  "p, li, ul, ol, td, th, tr, table, h1, h2, h3, h4, h5, h6, blockquote, pre, div, section, article, dd, dt";
// Text that is in the page but never shown: it cannot be scrolled to or seen.
const IGNORED = "script, style, noscript, [hidden], .sr-only";

export function supportsCustomHighlights(): boolean {
  return typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";
}

export interface ChatText {
  segments: SearchSegment[];
  nodes: Text[];
}

/**
 * The text of every question and answer under `container`, in reading order.
 * Text the browser does not draw (a closed <details>, display: none) is left
 * out: "Next" could not show it.
 */
export function collectChatText(container: ParentNode): ChatText {
  const segments: SearchSegment[] = [];
  const nodes: Text[] = [];
  const blockIds = new Map<Element, number>();
  const shown = new Map<Element, boolean>();
  const isShown = (element: Element) => {
    let visible = shown.get(element);
    if (visible === undefined) {
      visible = typeof element.checkVisibility === "function" ? element.checkVisibility() : true;
      shown.set(element, visible);
    }
    return visible;
  };
  const roots = container.querySelectorAll<HTMLElement>(`[${SEARCH_TEXT_ATTR}]`);

  roots.forEach((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
      const text = node.data;
      if (!text) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest(IGNORED) || !isShown(parent)) continue;
      // Text right inside a closed <details> is hidden, though the element is shown.
      if (parent instanceof HTMLDetailsElement && !parent.open) continue;
      const block = parent.closest(BLOCK_SELECTOR) ?? root;
      let id = blockIds.get(block);
      if (id === undefined) {
        id = blockIds.size;
        blockIds.set(block, id);
      }
      segments.push({ text, block: id });
      nodes.push(node);
    }
  });
  return { segments, nodes };
}

/** Every match of `query` in already collected text, as Ranges in reading order. */
export function matchRanges(text: ChatText, query: string): { ranges: Range[]; capped: boolean } {
  const { segments, nodes } = text;
  const { hits, capped } = findHits(segments, query);
  const ranges = hits.map((hit) => {
    const range = document.createRange();
    range.setStart(nodes[hit.startSegment], hit.startOffset);
    range.setEnd(nodes[hit.endSegment], hit.endOffset);
    return range;
  });
  return { ranges, capped };
}

/** Paint every match. Done once per scan; stepping only repaints the current one. */
export function paintAllMatches(ranges: Range[]): void {
  if (!supportsCustomHighlights()) return;
  if (ranges.length === 0) {
    CSS.highlights.delete(ALL_MATCHES);
    return;
  }
  CSS.highlights.set(ALL_MATCHES, new Highlight(...ranges));
}

/** Paint the current match in a stronger colour, drawn over the others. */
export function paintCurrentMatch(range: Range | undefined): void {
  if (!supportsCustomHighlights()) return;
  if (!range) {
    CSS.highlights.delete(CURRENT_MATCH);
    return;
  }
  const highlight = new Highlight(range);
  highlight.priority = 1;
  CSS.highlights.set(CURRENT_MATCH, highlight);
}

export function clearMatches(): void {
  if (!supportsCustomHighlights()) return;
  CSS.highlights.delete(ALL_MATCHES);
  CSS.highlights.delete(CURRENT_MATCH);
}

/** Scroll `container` so the match sits about a third of the way down. */
export function scrollToMatch(container: HTMLElement, range: Range): void {
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    // Not laid out (collapsed by a re-render); let the browser find the spot.
    const element = range.startContainer.parentElement;
    element?.scrollIntoView({ block: "center" });
    return;
  }
  const box = container.getBoundingClientRect();
  const top = container.scrollTop + (rect.top - box.top) - box.height * 0.33;
  container.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

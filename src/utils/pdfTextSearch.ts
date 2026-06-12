const SEARCH_ATTR = "data-pdf-search-match";

export function clearPdfSearchHighlights(container: HTMLElement) {
  // Unwrap legacy <mark> elements left by the old inject approach
  container.querySelectorAll(`mark[${SEARCH_ATTR}]`).forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) parent.insertBefore(mark.firstChild, mark);
    parent.removeChild(mark);
    if (parent instanceof Element) parent.normalize();
  });
  // Remove overlay divs (current approach)
  container.querySelectorAll(`div[${SEARCH_ATTR}]`).forEach((el) => el.remove());
}

interface SpanMapping {
  textNode: Text;
  start: number;
  end: number;
  textLayer: HTMLElement;
}

function buildSpanMapping(container: HTMLElement): { text: string; spans: SpanMapping[] } {
  // Leaf spans only — skips wrappers whose textContent would double-count
  const spanElements = Array.from(
    container.querySelectorAll(".textLayer span")
  ).filter((el) => !el.querySelector("span")) as HTMLSpanElement[];

  let text = "";
  const spans: SpanMapping[] = [];

  for (const span of spanElements) {
    const content = span.textContent ?? "";
    if (!content) continue;

    let textNode: Text | null = null;
    for (const child of span.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        textNode = child as Text;
        break;
      }
    }
    if (!textNode) continue;

    const textLayer = span.closest(".textLayer") as HTMLElement | null;
    if (!textLayer) continue;

    const start = text.length;
    text += content;
    spans.push({ textNode, start, end: text.length, textLayer });
  }

  return { text, spans };
}

export function applyPdfTextSearch(
  container: HTMLElement,
  query: string,
  currentMatchIndex: number
): number {
  clearPdfSearchHighlights(container);
  if (!query.trim()) return 0;

  const { text, spans } = buildSpanMapping(container);
  if (!text) return 0;

  const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");

  let matchCount = 0;
  let m: RegExpExecArray | null;

  while ((m = regex.exec(text)) !== null) {
    const matchStart = m.index;
    const matchEnd = m.index + m[0].length;
    const isActive = matchCount === currentMatchIndex;
    const color = isActive ? "rgba(251, 191, 36, 0.6)" : "rgba(254, 240, 138, 0.5)";

    for (const { textNode, start, end, textLayer } of spans) {
      if (end <= matchStart || start >= matchEnd) continue;

      const localStart = Math.max(matchStart, start) - start;
      const localEnd = Math.min(matchEnd, end) - start;

      // Guard against stale text nodes whose length doesn't match our mapping
      if (localStart >= textNode.data.length || localEnd > textNode.data.length) continue;

      try {
        const range = document.createRange();
        range.setStart(textNode, localStart);
        range.setEnd(textNode, localEnd);

        // getBoundingClientRect is viewport-relative for both range and layer;
        // subtracting the two gives the correct layer-relative coordinate regardless
        // of scroll position.
        const layerRect = textLayer.getBoundingClientRect();
        for (const rect of range.getClientRects()) {
          if (rect.width === 0 && rect.height === 0) continue;
          const overlay = document.createElement("div");
          overlay.setAttribute(SEARCH_ATTR, String(matchCount));
          overlay.style.cssText = `
            position: absolute;
            pointer-events: none;
            background-color: ${color};
            mix-blend-mode: multiply;
            border-radius: 1px;
            left: ${rect.left - layerRect.left}px;
            top: ${rect.top - layerRect.top}px;
            width: ${rect.width}px;
            height: ${rect.height}px;
          `;
          textLayer.appendChild(overlay);
        }
      } catch {
        // Range creation failed (invalid offsets or detached node); skip silently
      }
    }

    matchCount++;
  }

  return matchCount;
}

export function scrollToPdfSearchMatch(container: HTMLElement, matchIndex: number) {
  const el = container.querySelector(`div[${SEARCH_ATTR}="${matchIndex}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}

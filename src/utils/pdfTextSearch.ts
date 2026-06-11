const SEARCH_ATTR = "data-pdf-search-match";

export function clearPdfSearchHighlights(container: HTMLElement) {
  container.querySelectorAll(`span[${SEARCH_ATTR}]`).forEach((el) => {
    const span = el as HTMLSpanElement;
    span.removeAttribute(SEARCH_ATTR);
    span.style.backgroundColor = "";
  });
}

interface SpanMapping {
  span: HTMLSpanElement;
  start: number;
  end: number;
}

function buildSpanMapping(container: HTMLElement): { text: string; spans: SpanMapping[] } {
  const spanElements = Array.from(
    container.querySelectorAll(".textLayer span")
  ) as HTMLSpanElement[];

  let text = "";
  const spans: SpanMapping[] = [];

  for (const span of spanElements) {
    const content = span.textContent ?? "";
    if (!content) continue;
    const start = text.length;
    text += content;
    spans.push({ span, start, end: text.length });
  }

  return { text, spans };
}

function highlightSpanRange(
  spans: SpanMapping[],
  matchStart: number,
  matchEnd: number,
  matchIndex: number,
  isActive: boolean
) {
  for (const { span, start, end } of spans) {
    if (end <= matchStart || start >= matchEnd) continue;
    span.setAttribute(SEARCH_ATTR, String(matchIndex));
    span.style.backgroundColor = isActive
      ? "rgb(251, 191, 36)"
      : "rgb(254, 240, 138)";
  }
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

  const regex = new RegExp(
    query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    "gi"
  );

  let matchCount = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const isActive = matchCount === currentMatchIndex;
    highlightSpanRange(
      spans,
      match.index,
      match.index + match[0].length,
      matchCount,
      isActive
    );
    matchCount++;
  }

  return matchCount;
}

export function scrollToPdfSearchMatch(
  container: HTMLElement,
  matchIndex: number
) {
  const element = container.querySelector(
    `span[${SEARCH_ATTR}="${matchIndex}"]`
  );
  if (element) {
    element.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

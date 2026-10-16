import type { Highlight } from "@/contexts/HighlightsContext";

const HIGHLIGHT_COLOR_VALUES: Record<Highlight["color"], string> = {
  green: "rgb(167, 243, 208)",
  blue: "rgb(191, 219, 254)",
  red: "rgb(254, 202, 202)",
  purple: "rgb(221, 214, 254)",
  yellow: "rgb(254, 240, 138)",
};

function unwrapHighlightMark(el: Element) {
  const parent = el.parentNode;
  if (!parent) return;
  while (el.firstChild) {
    parent.insertBefore(el.firstChild, el);
  }
  parent.removeChild(el);
}

function applyHighlightToContainer(container: HTMLElement, highlight: Highlight): boolean {
  if (container.querySelector(`[data-highlight-id="${highlight.id}"]`)) {
    return true;
  }

  const normalizedHighlightText = highlight.text.replace(/\s+/g, " ").trim();
  const fullText = container.textContent || "";
  const normalizedFullText = fullText.replace(/\s+/g, " ");

  let matchIndex = normalizedFullText.indexOf(normalizedHighlightText);
  // Text now shown in capitals (bill headings) still finds a highlight saved on
  // its original case. Lowercasing must keep the length, or offsets would drift.
  const lowerFullText = normalizedFullText.toLowerCase();
  const lowerHighlightText = normalizedHighlightText.toLowerCase();
  if (
    matchIndex === -1 &&
    lowerFullText.length === normalizedFullText.length &&
    lowerHighlightText.length === normalizedHighlightText.length
  ) {
    matchIndex = lowerFullText.indexOf(lowerHighlightText);
  }
  if (matchIndex === -1) {
    return false;
  }

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, null);

  let currentPos = 0;
  let node: Text | null;
  const nodesToProcess: { node: Text; start: number; end: number }[] = [];

  const highlightStart = matchIndex;
  const highlightEnd = matchIndex + normalizedHighlightText.length;

  while ((node = walker.nextNode() as Text | null)) {
    const textContent = node.textContent || "";
    const normalizedText = textContent.replace(/\s+/g, " ");
    const nodeLength = normalizedText.length;
    const nodeStart = currentPos;
    const nodeEnd = currentPos + nodeLength;

    if (nodeEnd > highlightStart && nodeStart < highlightEnd) {
      const overlapStart = Math.max(0, highlightStart - nodeStart);
      const overlapEnd = Math.min(nodeLength, highlightEnd - nodeStart);

      if (overlapEnd > overlapStart) {
        nodesToProcess.push({
          node,
          start: overlapStart,
          end: overlapEnd,
        });
      }
    }

    currentPos = nodeEnd;
    if (currentPos >= highlightEnd) break;
  }

  let hadSuccessfulApply = false;
  nodesToProcess.forEach(({ node, start, end }, index) => {
    try {
      const actualText = node.textContent || "";
      const range = document.createRange();
      range.setStart(node, Math.min(start, actualText.length));
      range.setEnd(node, Math.min(end, actualText.length));

      const highlightSpan = document.createElement("mark");
      highlightSpan.className = "highlight-mark";
      highlightSpan.style.backgroundColor = HIGHLIGHT_COLOR_VALUES[highlight.color];
      highlightSpan.style.padding = "0.1em 0";
      highlightSpan.style.borderRadius =
        index === 0
          ? "0.2em 0 0 0.2em"
          : index === nodesToProcess.length - 1
            ? "0 0.2em 0.2em 0"
            : "0";
      highlightSpan.style.cursor = "pointer";
      highlightSpan.dataset.highlightId = highlight.id;

      range.surroundContents(highlightSpan);
      hadSuccessfulApply = true;
    } catch (e) {
      console.debug("Could not apply highlight segment:", e);
    }
  });

  return hadSuccessfulApply;
}

/** Run work during idle time so scroll/wheel handlers stay responsive. */
export function scheduleNonBlockingTask(task: () => void): () => void {
  if (typeof requestIdleCallback !== "undefined") {
    const id = requestIdleCallback(task, { timeout: 250 });
    return () => cancelIdleCallback(id);
  }

  const id = window.setTimeout(task, 0);
  return () => window.clearTimeout(id);
}

/** Apply only added/removed highlights — never strip and rebuild the whole document. */
export function syncDocumentHighlightsIncremental(
  container: HTMLElement,
  highlights: Highlight[],
  previousHighlightIds: Set<string>
): Set<string> {
  const nextIds = new Set(highlights.map((h) => h.id));

  for (const id of previousHighlightIds) {
    if (nextIds.has(id)) continue;
    container.querySelectorAll(`[data-highlight-id="${id}"]`).forEach(unwrapHighlightMark);
  }

  for (const highlight of highlights) {
    if (!previousHighlightIds.has(highlight.id)) {
      applyHighlightToContainer(container, highlight);
    }
  }

  return nextIds;
}

/** Initial mount: apply any highlights not already in the DOM. */
export function ensureDocumentHighlights(container: HTMLElement, highlights: Highlight[]) {
  for (const highlight of highlights) {
    if (!container.querySelector(`[data-highlight-id="${highlight.id}"]`)) {
      applyHighlightToContainer(container, highlight);
    }
  }
}

const SEARCH_ATTR = "data-search-match";

export function clearIframeSearchMarks(doc: Document) {
  doc.querySelectorAll(`mark[${SEARCH_ATTR}]`).forEach((el) => {
    const parent = el.parentNode;
    if (!parent) return;
    while (el.firstChild) parent.insertBefore(el.firstChild, el);
    parent.removeChild(el);
  });
  doc.body?.normalize();
}

export function applyIframeSearchHighlight(
  doc: Document,
  query: string,
  currentMatchIndex: number
): number {
  clearIframeSearchMarks(doc);

  if (!query.trim() || !doc.body) return 0;

  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(escaped, "gi");
  let matchCount = 0;
  let globalMatchIndex = 0;

  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (parent?.closest(`mark[${SEARCH_ATTR}]`)) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const textNodes: Text[] = [];
  let node: Text | null;
  while ((node = walker.nextNode() as Text | null)) {
    if (node.textContent?.trim()) textNodes.push(node);
  }

  for (const textNode of textNodes) {
    const text = textNode.textContent ?? "";
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    const matches: { index: number; length: number; globalIndex: number }[] = [];

    while ((match = regex.exec(text)) !== null) {
      matches.push({
        index: match.index,
        length: match[0].length,
        globalIndex: globalMatchIndex,
      });
      globalMatchIndex++;
    }

    if (matches.length === 0) continue;
    matchCount += matches.length;

    for (let i = matches.length - 1; i >= 0; i--) {
      const { index, length, globalIndex } = matches[i];
      try {
        const range = doc.createRange();
        range.setStart(textNode, index);
        range.setEnd(textNode, index + length);
        const mark = doc.createElement("mark");
        mark.setAttribute(SEARCH_ATTR, String(globalIndex));
        mark.className =
          globalIndex === currentMatchIndex
            ? "bg-amber-400 dark:bg-amber-600"
            : "bg-yellow-200 dark:bg-yellow-900";
        range.surroundContents(mark);
      } catch {
        // Range may cross element boundaries — skip silently.
      }
    }
  }

  return matchCount;
}

export function scrollToIframeSearchMatch(doc: Document, matchIndex: number) {
  const element = doc.querySelector(`mark[${SEARCH_ATTR}="${matchIndex}"]`);
  if (element) {
    element.scrollIntoView({ behavior: "smooth", block: "center" });
  }
}

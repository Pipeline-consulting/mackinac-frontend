import { useEffect, useMemo } from 'react';
import { scrollToMatch } from '@/utils/textHighlighter';
import { highlightHtml, withCurrentMatch } from '@/utils/htmlSearchHighlight';
import { escapeHtml } from '@/utils/htmlText';

interface MackinacArticleFormatterProps {
  content: string;
  title?: string;
  authors?: string[];
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

/**
 * A stored title as it reads: entities decoded, tags dropped. The
 * parsed document is never attached, so nothing in it loads or runs.
 */
function readableText(value: string): string {
  return new DOMParser().parseFromString(value, 'text/html').body.textContent ?? '';
}

export function MackinacArticleFormatter({
  content,
  title,
  authors,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MackinacArticleFormatterProps) {
  // Title and byline are shown as text. The authors arrive as plain text,
  // already decoded and cleaned by the formatter (`authorNames`, PIP-1426), so
  // they are only escaped here. Worked out again only when they change, not
  // on every search keystroke.
  const titleText = useMemo(() => (title ? readableText(title) : ''), [title]);
  const authorsLine = useMemo(() => (authors ?? []).join(', '), [authors]);

  // One search highlighter for the whole article (PIP-1381): a match is found
  // in the text as it reads, never inside an entity such as &amp;, and the
  // count is the number of matches marked. Title, byline and body are
  // numbered in reading order. The search runs when the text or query
  // changes; moving between matches only swaps the current mark's class.
  const found = useMemo(() => {
    const titlePart = highlightHtml(escapeHtml(titleText), searchQuery, -1);
    const bylinePart = highlightHtml(escapeHtml(authorsLine), searchQuery, -1, titlePart.count);
    const bodyPart = highlightHtml(content || '', searchQuery, -1, titlePart.count + bylinePart.count);
    return {
      title: titlePart.html,
      byline: bylinePart.html,
      body: bodyPart.html,
      count: titlePart.count + bylinePart.count + bodyPart.count,
    };
  }, [titleText, authorsLine, content, searchQuery]);

  const marked = useMemo(
    () =>
      found.count === 0
        ? found
        : {
            ...found,
            title: withCurrentMatch(found.title, currentMatchIndex),
            byline: withCurrentMatch(found.byline, currentMatchIndex),
            body: withCurrentMatch(found.body, currentMatchIndex),
          },
    [found, currentMatchIndex]
  );

  useEffect(() => {
    onMatchesFound?.(searchQuery ? marked.count : 0);
  }, [searchQuery, marked.count, onMatchesFound]);

  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      const timer = setTimeout(() => scrollToMatch(currentMatchIndex), 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  return (
    <article className="legal-document">
      {titleText && (
        <h2
          className="legal-heading-main"
          dangerouslySetInnerHTML={{ __html: marked.title }}
        />
      )}
      {authorsLine && (
        <p
          className="text-sm text-muted-foreground mb-6"
          dangerouslySetInnerHTML={{ __html: `By ${marked.byline}` }}
        />
      )}
      <div
        className="legal-content legal-html-content prose prose-sm sm:prose md:prose-lg max-w-none min-w-0"
        dangerouslySetInnerHTML={{ __html: marked.body }}
      />
    </article>
  );
}

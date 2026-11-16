import { useEffect, useMemo } from 'react';
import { scrollToMatch } from '@/utils/textHighlighter';
import { highlightHtml } from '@/utils/htmlSearchHighlight';
import { authorNames } from '@/utils/authors';

interface MackinacArticleFormatterProps {
  content: string;
  title?: string;
  authors?: string[];
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

/**
 * A stored title or byline as it reads: entities decoded, tags dropped. The
 * parsed document is never attached, so nothing in it loads or runs.
 */
function readableText(value: string): string {
  return new DOMParser().parseFromString(value, 'text/html').body.textContent ?? '';
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function MackinacArticleFormatter({
  content,
  title,
  authors,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MackinacArticleFormatterProps) {
  // Title and byline are shown as text, read as they display: decoded before
  // the author check, so "n&#97;n", "N&#47;A" or "&nbsp;" is no author and
  // never an empty "By" (PIP-1426). The formatter already drops missing
  // authors; this keeps any other caller from printing "By nan". Worked out
  // again only when they change, not on every search keystroke.
  const titleText = useMemo(() => (title ? readableText(title) : ''), [title]);
  const authorsLine = useMemo(
    () =>
      authorNames((authors ?? []).map((name) => (typeof name === 'string' ? readableText(name) : name))).join(', '),
    [authors]
  );

  // One search highlighter for the whole article (PIP-1381): a match is found
  // in the text as it reads, never inside an entity such as &amp;, and the
  // count is the number of matches marked. Title, byline and body are
  // numbered in reading order.
  const marked = useMemo(() => {
    const titlePart = highlightHtml(escapeHtml(titleText), searchQuery, currentMatchIndex);
    const bylinePart = highlightHtml(escapeHtml(authorsLine), searchQuery, currentMatchIndex, titlePart.count);
    const bodyPart = highlightHtml(
      content || '',
      searchQuery,
      currentMatchIndex,
      titlePart.count + bylinePart.count
    );
    return {
      title: titlePart.html,
      byline: bylinePart.html,
      body: bodyPart.html,
      count: titlePart.count + bylinePart.count + bodyPart.count,
    };
  }, [titleText, authorsLine, content, searchQuery, currentMatchIndex]);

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

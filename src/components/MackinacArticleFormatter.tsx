import { useEffect, useMemo } from 'react';
import { countSearchMatches, scrollToMatch } from '@/utils/textHighlighter';
import { authorNames } from '@/utils/authors';

interface MackinacArticleFormatterProps {
  content: string;
  title?: string;
  authors?: string[];
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function highlightInHtml(html: string, searchQuery: string, currentMatchIndex: number, offset: number): string {
  if (!searchQuery) return html;
  const escapedQuery = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let matchCounter = offset;
  return html.replace(/(<[^>]*>)|([^<]+)/g, (match, tag, text) => {
    if (tag) return tag;
    if (!text) return match;
    const regex = new RegExp(`(${escapedQuery})`, 'gi');
    return text.replace(regex, (m: string) => {
      const idx = matchCounter++;
      const isActive = idx === currentMatchIndex;
      return `<mark data-search-match="${idx}" class="${isActive ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}">${m}</mark>`;
    });
  });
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

/**
 * Plain text as safe HTML, with search hits marked. Matches are found in the
 * text itself and each piece is escaped, so a hit never lands inside an entity.
 */
function highlightPlainText(text: string, searchQuery: string, currentMatchIndex: number, offset: number): string {
  if (!searchQuery) return escapeHtml(text);
  const escapedQuery = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let matchCounter = offset;
  let html = '';
  let last = 0;
  for (const match of text.matchAll(new RegExp(escapedQuery, 'gi'))) {
    const at = match.index ?? 0;
    const idx = matchCounter++;
    const isActive = idx === currentMatchIndex;
    html += escapeHtml(text.slice(last, at));
    html += `<mark data-search-match="${idx}" class="${isActive ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}">${escapeHtml(match[0])}</mark>`;
    last = at + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
}

export function MackinacArticleFormatter({
  content,
  title,
  authors = [],
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MackinacArticleFormatterProps) {
  // The formatter already drops missing authors; this keeps any other caller
  // from printing "By nan" (PIP-1426). Title and byline are shown as text,
  // parsed again only when they change (the search box re-renders per key).
  const authorsJoined = authorNames(authors).join(', ');
  const authorsLine = useMemo(() => readableText(authorsJoined), [authorsJoined]);
  const titleText = useMemo(() => (title ? readableText(title) : ''), [title]);

  const titleMatchCount = useMemo(
    () => (titleText ? countSearchMatches(titleText, searchQuery) : 0),
    [titleText, searchQuery]
  );

  const authorsMatchCount = useMemo(
    () => (authorsLine ? countSearchMatches(authorsLine, searchQuery) : 0),
    [authorsLine, searchQuery]
  );

  const contentMatchCount = useMemo(
    () => (content ? countSearchMatches(stripHtmlTags(content), searchQuery) : 0),
    [content, searchQuery]
  );

  useEffect(() => {
    if (!searchQuery) {
      onMatchesFound?.(0);
      return;
    }
    onMatchesFound?.(titleMatchCount + authorsMatchCount + contentMatchCount);
  }, [searchQuery, titleMatchCount, authorsMatchCount, contentMatchCount, onMatchesFound]);

  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      const timer = setTimeout(() => scrollToMatch(currentMatchIndex), 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  const titleHtml = titleText
    ? highlightPlainText(titleText, searchQuery, currentMatchIndex, 0)
    : '';
  const authorsHtml = authorsLine
    ? highlightPlainText(authorsLine, searchQuery, currentMatchIndex, titleMatchCount)
    : '';
  const contentHtml = content
    ? highlightInHtml(content, searchQuery, currentMatchIndex, titleMatchCount + authorsMatchCount)
    : '';

  return (
    <article className="legal-document">
      {titleText && (
        <h2
          className="legal-heading-main"
          dangerouslySetInnerHTML={{ __html: titleHtml }}
        />
      )}
      {authorsLine && (
        <p
          className="text-sm text-muted-foreground mb-6"
          dangerouslySetInnerHTML={{ __html: `By ${authorsHtml}` }}
        />
      )}
      <div
        className="legal-content legal-html-content prose prose-sm sm:prose md:prose-lg max-w-none min-w-0"
        dangerouslySetInnerHTML={{ __html: contentHtml }}
      />
    </article>
  );
}

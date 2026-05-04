import { useEffect, useMemo } from 'react';
import { countSearchMatches, scrollToMatch } from '@/utils/textHighlighter';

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

function highlightPlainText(text: string, searchQuery: string, currentMatchIndex: number, offset: number): string {
  if (!searchQuery) return text;
  const escapedQuery = searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escapedQuery})`, 'gi');
  let matchCounter = offset;
  return text.replace(regex, (m: string) => {
    const idx = matchCounter++;
    const isActive = idx === currentMatchIndex;
    return `<mark data-search-match="${idx}" class="${isActive ? 'bg-amber-400 dark:bg-amber-600' : 'bg-yellow-200 dark:bg-yellow-900'}">${m}</mark>`;
  });
}

export function MackinacArticleFormatter({
  content,
  title,
  authors = [],
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MackinacArticleFormatterProps) {
  const authorsLine = authors.length > 0 ? authors.join(', ') : '';

  const titleMatchCount = useMemo(
    () => (title ? countSearchMatches(title, searchQuery) : 0),
    [title, searchQuery]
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

  const titleHtml = title
    ? highlightPlainText(title, searchQuery, currentMatchIndex, 0)
    : '';
  const authorsHtml = authorsLine
    ? highlightPlainText(authorsLine, searchQuery, currentMatchIndex, titleMatchCount)
    : '';
  const contentHtml = content
    ? highlightInHtml(content, searchQuery, currentMatchIndex, titleMatchCount + authorsMatchCount)
    : '';

  return (
    <article className="legal-document">
      {title && (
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

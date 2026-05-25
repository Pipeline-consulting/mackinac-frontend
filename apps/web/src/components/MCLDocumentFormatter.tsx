import { useEffect, useMemo } from 'react';
import { countSearchMatches, highlightSearchTerm, scrollToMatch } from '@/utils/textHighlighter';

interface MCLDocumentFormatterProps {
  content: string;
  title?: string;
  actDescription?: string;
  actDocument?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

function isHtmlContent(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && /<\s*\/?\s*[a-z][^>]*>/i.test(trimmed);
}

function injectHighlights(html: string, searchQuery: string, currentMatchIndex: number): string {
  if (!searchQuery) return html;
  let matchIndex = 0;
  const searchRegex = new RegExp(
    `(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`,
    'gi'
  );
  return html.replace(/(<[^>]*>)|([^<]+)/g, (match, tag, text) => {
    if (tag) return tag;
    if (!text) return match;
    return text.replace(searchRegex, (m: string) => {
      const idx = matchIndex++;
      const isActive = idx === currentMatchIndex;
      return `<mark data-search-match="${idx}" class="${isActive ? 'bg-amber-400' : 'bg-yellow-200'}">${m}</mark>`;
    });
  });
}

export function MCLDocumentFormatter({
  content,
  title,
  actDescription,
  actDocument,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MCLDocumentFormatterProps) {
  // Count matches and report to parent
  useEffect(() => {
    if (!onMatchesFound) return;
    const textContent = isHtmlContent(content)
      ? content.replace(/<[^>]*>/g, '')
      : content;
    onMatchesFound(countSearchMatches(textContent, searchQuery));
  }, [content, searchQuery, onMatchesFound]);

  // Scroll to active match
  useEffect(() => {
    if (searchQuery) scrollToMatch(currentMatchIndex);
  }, [currentMatchIndex, searchQuery]);

  if (!content) return null;

  if (isHtmlContent(content)) {
    const highlighted = injectHighlights(content, searchQuery, currentMatchIndex);
    const lowerContent = content.toLowerCase();
    const hasExcerptHeading = lowerContent.includes('class="excerpt"') || lowerContent.includes("class='excerpt'");
    const hasActDescription = !!actDescription && lowerContent.includes(actDescription.toLowerCase());
    const hasActDocument = !!actDocument && lowerContent.includes(actDocument.toLowerCase());
    const shouldRenderFallbackHeading = (actDescription || actDocument) && !(hasExcerptHeading || (hasActDescription && hasActDocument));

    return (
      <div className="legal-document">
        {shouldRenderFallbackHeading && (
          <div className="legal-content legal-html-content">
            <div className="excerpt" style={{ textAlign: "center", fontWeight: "bold" }}>
              {actDescription && <h1 className="h2">{actDescription}</h1>}
              {actDocument && (
                <>
                  <br />
                  <h1 className="h3">{actDocument}</h1>
                </>
              )}
            </div>
            <br />
          </div>
        )}
        <div
          className="legal-content legal-html-content min-w-0"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      </div>
    );
  }

  return (
    <div className="legal-document">
      {title && <h2 className="legal-heading-main">{title}</h2>}
      <div className="legal-content">
        <p className="legal-paragraph whitespace-pre-line">
          {highlightSearchTerm(content, searchQuery, 0, currentMatchIndex)}
        </p>
      </div>
    </div>
  );
}

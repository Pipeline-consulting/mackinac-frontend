import { useEffect } from 'react';
import { countSearchMatches, highlightSearchTerm, scrollToMatch } from '@/utils/textHighlighter';

interface MCLDocumentFormatterProps {
  content: string;
  title?: string;
  actDescription?: string;
  actDocument?: string;
  sectionNumber?: string;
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

function CitationHeader({
  actDescription,
  actDocument,
  sectionNumber,
}: {
  actDescription?: string;
  actDocument?: string;
  sectionNumber?: string;
}) {
  if (!actDescription && !actDocument && !sectionNumber) return null;

  return (
    <div className="legal-content legal-html-content">
      <div className="excerpt" style={{ textAlign: 'center', fontWeight: 'bold' }}>
        {actDescription && <h1 className="h2">{actDescription}</h1>}
        {actDocument && (
          <>
            <br />
            <h1 className="h3">{actDocument}</h1>
          </>
        )}
        {sectionNumber && (
          <>
            <br />
            <h1 className="h3">MCL {sectionNumber}</h1>
          </>
        )}
      </div>
      <br />
    </div>
  );
}

export function MCLDocumentFormatter({
  content,
  title,
  actDescription,
  actDocument,
  sectionNumber,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound,
}: MCLDocumentFormatterProps) {
  useEffect(() => {
    if (!onMatchesFound) return;
    const textContent = isHtmlContent(content)
      ? content.replace(/<[^>]*>/g, '')
      : content;
    onMatchesFound(countSearchMatches(textContent, searchQuery));
  }, [content, searchQuery, onMatchesFound]);

  useEffect(() => {
    if (searchQuery) scrollToMatch(currentMatchIndex);
  }, [currentMatchIndex, searchQuery]);

  if (!content) return null;

  const mclLabel = sectionNumber ? `MCL ${sectionNumber}` : '';
  const lowerContent = content.toLowerCase();
  const hasExcerptHeading =
    lowerContent.includes('class="excerpt"') || lowerContent.includes("class='excerpt'");
  const hasActDescription =
    !!actDescription && lowerContent.includes(actDescription.toLowerCase());
  const hasActDocument = !!actDocument && lowerContent.includes(actDocument.toLowerCase());
  const hasMclLabel = !!mclLabel && lowerContent.includes(mclLabel.toLowerCase());
  const actAlreadyInContent =
    hasExcerptHeading || (hasActDescription && hasActDocument);

  // Always surface Act + title + MCL together when we have structured citation fields.
  // If the HTML already has an excerpt with Act info, still inject MCL when missing.
  const showFullCitationHeader =
    !actAlreadyInContent && !!(actDescription || actDocument || sectionNumber);
  const showMclOnlyHeader = actAlreadyInContent && !!sectionNumber && !hasMclLabel;

  if (isHtmlContent(content)) {
    const highlighted = injectHighlights(content, searchQuery, currentMatchIndex);

    return (
      <div className="legal-document">
        {showFullCitationHeader && (
          <CitationHeader
            actDescription={actDescription}
            actDocument={actDocument}
            sectionNumber={sectionNumber}
          />
        )}
        {showMclOnlyHeader && (
          <CitationHeader sectionNumber={sectionNumber} />
        )}
        <div
          className="legal-content legal-html-content min-w-0"
          dangerouslySetInnerHTML={{ __html: highlighted }}
        />
      </div>
    );
  }

  // Plain-text MCL content does not carry excerpt/act headers the HTML path can
  // duplicate, so the showFullCitationHeader / showMclOnlyHeader dedup logic
  // above does not apply — render CitationHeader whenever citation fields exist.
  return (
    <div className="legal-document">
      {(actDescription || actDocument || sectionNumber) && (
        <CitationHeader
          actDescription={actDescription}
          actDocument={actDocument}
          sectionNumber={sectionNumber}
        />
      )}
      {title && <h2 className="legal-heading-main">{title}</h2>}
      <div className="legal-content">
        <p className="legal-paragraph whitespace-pre-line">
          {highlightSearchTerm(content, searchQuery, 0, currentMatchIndex)}
        </p>
      </div>
    </div>
  );
}

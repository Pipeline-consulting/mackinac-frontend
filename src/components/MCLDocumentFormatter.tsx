import { useMemo, useEffect } from 'react';
import { addParagraphBreaks } from '@/utils/documentFormatter';
import { highlightSearchTerm, countSearchMatches, scrollToMatch } from '@/utils/textHighlighter';

interface MCLDocumentFormatterProps {
  content: any;
  title?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function MCLDocumentFormatter({ 
  content, 
  title,
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound 
}: MCLDocumentFormatterProps) {

  // Count matches when search query changes
  useEffect(() => {
    if (!searchQuery || !content) {
      onMatchesFound?.(0);
      return;
    }
    
    const textContent = typeof content === 'string' ? content : content.content || '';
    const actInfo = content.act_info || {};
    const allText = (actInfo.act_description || '') + ' ' + (content.title || title || '') + ' ' + textContent;
    
    const matchCount = countSearchMatches(allText, searchQuery);
    onMatchesFound?.(matchCount);
  }, [searchQuery, content, title, onMatchesFound]);

  // Scroll to current match when it changes
  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      const timer = setTimeout(() => {
        scrollToMatch(currentMatchIndex);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  const formattedContent = useMemo(() => {
    if (!content) return null;

    const textContent = typeof content === 'string' ? content : content.content || '';
    const actInfo = content.act_info || {};
    const sectionNumber = content.start || content.section_number || '';
    const sectionTitle = content.title || title || '';

    // Track running offset
    let runningOffset = 0;

    // Count matches in act description and title first
    const actDescMatchCount = countSearchMatches(actInfo.act_description || '', searchQuery);
    const actNumMatchCount = countSearchMatches(actInfo.act_number || '', searchQuery);
    const sectionTitleMatchCount = countSearchMatches(sectionTitle, searchQuery);

    // Don't separate history - keep it inline with the main content
    let mainContent = addParagraphBreaks(textContent, 'Michigan Compiled Laws');

    // Calculate offset for main content (after header elements)
    const headerOffset = actDescMatchCount + actNumMatchCount + sectionTitleMatchCount;
    runningOffset = headerOffset;

    // Split into natural legal paragraphs
    // Look for paragraph breaks in the original content (double newlines)
    // or create them only at key legal markers
    const paragraphs = mainContent.split(/\n{2,}/).filter(p => p.trim());

    const formattedParagraphs = paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.replace(/\n/g, ' ').trim();
      const paragraphMatchCount = countSearchMatches(trimmed, searchQuery);
      const currentOffset = runningOffset;
      runningOffset += paragraphMatchCount;
      
      // Check if this is a History line (should be styled differently)
      if (trimmed.match(/^History:/i)) {
        return (
          <p key={index} className="mcl-history-inline">
            {searchQuery ? highlightSearchTerm(trimmed, searchQuery, currentOffset, currentMatchIndex) : trimmed}
          </p>
        );
      }

      // Regular legal paragraph with first-line indent
      return (
        <p key={index} className="mcl-paragraph">
          {searchQuery ? highlightSearchTerm(trimmed, searchQuery, currentOffset, currentMatchIndex) : trimmed}
        </p>
      );
    });

    return {
      actDescription: actInfo.act_description,
      actDescOffset: 0,
      actNumber: actInfo.act_number,
      actNumOffset: actDescMatchCount,
      sectionNumber,
      sectionTitle,
      sectionTitleOffset: actDescMatchCount + actNumMatchCount,
      paragraphs: formattedParagraphs
    };
  }, [content, title, searchQuery, currentMatchIndex]);

  if (!formattedContent) return null;

  // Helper to apply highlighting with offset
  const highlight = (text: string, offset: number) => 
    searchQuery ? highlightSearchTerm(text, searchQuery, offset, currentMatchIndex) : text;

  return (
    <div className="mcl-document">
      {/* Act Title */}
      {formattedContent.actDescription && (
        <h1 className="mcl-title">
          {highlight(formattedContent.actDescription, formattedContent.actDescOffset)}
        </h1>
      )}
      
      {/* Act Number */}
      {formattedContent.actNumber && (
        <p className="mcl-act-info">
          {highlight(formattedContent.actNumber, formattedContent.actNumOffset)}
        </p>
      )}

      {/* Section Header */}
      {(formattedContent.sectionNumber || formattedContent.sectionTitle) && (
        <h2 className="mcl-section-header">
          {formattedContent.sectionNumber && (
            <span className="mcl-section-number">{formattedContent.sectionNumber} </span>
          )}
          {formattedContent.sectionTitle && (
            <span>{highlight(formattedContent.sectionTitle, formattedContent.sectionTitleOffset)}</span>
          )}
        </h2>
      )}

      {/* Main Content - History is now inline with paragraphs */}
      <div>
        {formattedContent.paragraphs}
      </div>
    </div>
  );
}

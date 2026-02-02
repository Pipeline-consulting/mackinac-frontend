import { useMemo, useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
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
  const [historyExpanded, setHistoryExpanded] = useState(false);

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

    // Parse the content to separate history section
    const historyMatch = textContent.match(/History:\s*(.+?)(?=\n\n|$)/is);
    const formerMatch = textContent.match(/Former:\s*(.+?)(?=\n\n|$)/is);
    const popularMatch = textContent.match(/Popular name:\s*(.+?)(?=\n\n|$)/is);
    
    let mainContent = textContent;
    let historyText = historyMatch ? historyMatch[1].trim() : '';
    let formerText = formerMatch ? formerMatch[1].trim() : '';
    let popularText = popularMatch ? popularMatch[1].trim() : '';

    // Remove history sections from main content
    if (historyMatch) {
      mainContent = mainContent.replace(historyMatch[0], '').trim();
    }
    if (formerMatch) {
      mainContent = mainContent.replace(formerMatch[0], '').trim();
    }
    if (popularMatch) {
      mainContent = mainContent.replace(popularMatch[0], '').trim();
    }

    // Calculate offset for main content (after header elements)
    const headerOffset = actDescMatchCount + actNumMatchCount + sectionTitleMatchCount;
    runningOffset = headerOffset;

    // Split content into paragraphs
    const paragraphs = mainContent.split(/\n\n+/).filter(p => p.trim());

    const formattedParagraphs = paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      const paragraphMatchCount = countSearchMatches(trimmed, searchQuery);
      const currentOffset = runningOffset;
      runningOffset += paragraphMatchCount;
      
      // Detect "Sec. X." prefix
      const secMatch = trimmed.match(/^(Sec\.\s+\d+\.)\s*(.+)/is);
      if (secMatch) {
        const secPrefix = secMatch[1];
        const rest = secMatch[2];
        const secMatchCount = countSearchMatches(secPrefix, searchQuery);
        return (
          <div key={index} className="mcl-section-content">
            <span className="mcl-sec-prefix">{secPrefix}</span>
            <span> {searchQuery ? highlightSearchTerm(rest, searchQuery, currentOffset + secMatchCount, currentMatchIndex) : rest}</span>
          </div>
        );
      }

      // Detect subsection markers like (a), (b), (1), (2), (i), (ii)
      const subsectionMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (subsectionMatch) {
        const marker = subsectionMatch[1];
        const text = subsectionMatch[2];
        const markerMatchCount = countSearchMatches(marker, searchQuery);
        
        // Determine indentation level
        let indentClass = 'mcl-indent-1';
        if (marker.match(/\([a-z]\)/)) {
          indentClass = 'mcl-indent-2';
        } else if (marker.match(/\([ivx]+\)/)) {
          indentClass = 'mcl-indent-3';
        }
        
        return (
          <p key={index} className={`mcl-section-content ${indentClass}`}>
            <span className="font-semibold">{marker}</span>
            <span> {searchQuery ? highlightSearchTerm(text, searchQuery, currentOffset + markerMatchCount, currentMatchIndex) : text}</span>
          </p>
        );
      }

      // Detect ALL CAPS headings (but not too long)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="mcl-heading-centered">
            {searchQuery ? highlightSearchTerm(trimmed, searchQuery, currentOffset, currentMatchIndex) : trimmed}
          </h3>
        );
      }

      // Regular paragraph
      return (
        <p key={index} className="mcl-section-content">
          {searchQuery ? highlightSearchTerm(trimmed, searchQuery, currentOffset, currentMatchIndex) : trimmed}
        </p>
      );
    });

    // Calculate history offset
    const mainContentMatchCount = countSearchMatches(mainContent, searchQuery);
    const historyOffset = headerOffset + mainContentMatchCount;

    return {
      actDescription: actInfo.act_description,
      actDescOffset: 0,
      actNumber: actInfo.act_number,
      actNumOffset: actDescMatchCount,
      sectionNumber,
      sectionTitle,
      sectionTitleOffset: actDescMatchCount + actNumMatchCount,
      paragraphs: formattedParagraphs,
      history: historyText,
      historyOffset,
      former: formerText,
      formerOffset: historyOffset + countSearchMatches(historyText, searchQuery),
      popular: popularText,
      popularOffset: historyOffset + countSearchMatches(historyText, searchQuery) + countSearchMatches(formerText, searchQuery)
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
      {formattedContent.sectionNumber && (
        <h2 className="mcl-section-header">
          <span className="mcl-section-number">{formattedContent.sectionNumber}</span>
          {formattedContent.sectionTitle && (
            <span> {highlight(formattedContent.sectionTitle, formattedContent.sectionTitleOffset)}</span>
          )}
        </h2>
      )}

      {/* Main Content */}
      <div className="space-y-4">
        {formattedContent.paragraphs}
      </div>

      {/* History Section (Collapsible) */}
      {formattedContent.history && (
        <div className="mcl-history">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setHistoryExpanded(!historyExpanded)}
            className="mb-2 p-0 h-auto font-semibold hover:bg-transparent"
          >
            <span className="mcl-history-label">History:</span>
            {historyExpanded ? (
              <ChevronUp className="h-4 w-4 ml-1" />
            ) : (
              <ChevronDown className="h-4 w-4 ml-1" />
            )}
          </Button>
          
          {historyExpanded && (
            <div className="mt-2">
              <p>{highlight(formattedContent.history, formattedContent.historyOffset)}</p>
            </div>
          )}
        </div>
      )}

      {/* Former Section */}
      {formattedContent.former && (
        <div className="mcl-former">
          <span className="font-semibold">Former:</span> {highlight(formattedContent.former, formattedContent.formerOffset)}
        </div>
      )}

      {/* Popular Name */}
      {formattedContent.popular && (
        <div className="mcl-former">
          <span className="font-semibold">Popular name:</span> {highlight(formattedContent.popular, formattedContent.popularOffset)}
        </div>
      )}
    </div>
  );
}

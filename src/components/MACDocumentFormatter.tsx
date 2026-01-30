import { useMemo, useEffect } from 'react';
import { highlightSearchTerm, countSearchMatches, scrollToMatch } from '@/utils/textHighlighter';

interface MACDocumentFormatterProps {
  content: string;
  title?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function MACDocumentFormatter({ 
  content, 
  title, 
  searchQuery = '',
  currentMatchIndex = 0,
  onMatchesFound 
}: MACDocumentFormatterProps) {
  
  // Count matches when search query changes
  useEffect(() => {
    if (!searchQuery || !content) {
      onMatchesFound?.(0);
      return;
    }
    
    const titleMatches = countSearchMatches(title || '', searchQuery);
    const contentMatches = countSearchMatches(content, searchQuery);
    onMatchesFound?.(titleMatches + contentMatches);
  }, [searchQuery, content, title, onMatchesFound]);

  // Scroll to current match when it changes
  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      // Small delay to ensure DOM is updated
      const timer = setTimeout(() => {
        scrollToMatch(currentMatchIndex);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [currentMatchIndex, searchQuery]);

  // Track match offset for each element
  const formattedContent = useMemo(() => {
    if (!content) return null;

    // Calculate title matches to offset content matches
    const titleMatchCount = countSearchMatches(title || '', searchQuery);
    let runningMatchOffset = titleMatchCount;

    // Split content into paragraphs
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim());

    return paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      const paragraphMatchCount = countSearchMatches(trimmed, searchQuery);
      const currentOffset = runningMatchOffset;
      runningMatchOffset += paragraphMatchCount;
      
      // Helper to parse inline markdown (bold) with search highlighting
      const parseInlineMarkdown = (text: string, offset: number): React.ReactNode => {
        const parts = text.split(/(\*\*[^*]+\*\*)/g);
        let internalOffset = offset;
        
        return parts.map((part, i) => {
          if (part.startsWith('**') && part.endsWith('**')) {
            const boldText = part.slice(2, -2);
            const boldMatchCount = countSearchMatches(boldText, searchQuery);
            const boldOffset = internalOffset;
            internalOffset += boldMatchCount;
            return <strong key={i}>{searchQuery ? highlightSearchTerm(boldText, searchQuery, boldOffset, currentMatchIndex) : boldText}</strong>;
          }
          const partMatchCount = countSearchMatches(part, searchQuery);
          const partOffset = internalOffset;
          internalOffset += partMatchCount;
          return searchQuery ? highlightSearchTerm(part, searchQuery, partOffset, currentMatchIndex) : part;
        });
      };
      
      // Detect rule numbers at start of line (e.g., "R 338.1234")
      const ruleNumberMatch = trimmed.match(/^(R\s+\d+(?:\.\d+)*)/);
      if (ruleNumberMatch) {
        const ruleNum = ruleNumberMatch[1];
        const rest = trimmed.substring(ruleNum.length).trim();
        const ruleNumMatchCount = countSearchMatches(ruleNum, searchQuery);
        
        return (
          <p key={index} className="legal-paragraph legal-rule-number">
            <span className="legal-section-number">
              {searchQuery ? highlightSearchTerm(ruleNum, searchQuery, currentOffset, currentMatchIndex) : ruleNum}
            </span>
            {rest && <span className="ml-2">{parseInlineMarkdown(rest, currentOffset + ruleNumMatchCount)}</span>}
          </p>
        );
      }

      // Detect numbered items like "(1)", "(a)", "(i)"
      const numberedMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (numberedMatch) {
        const number = numberedMatch[1];
        const text = numberedMatch[2];
        const indent = number.match(/\([0-9]+\)/) ? 'legal-indent-1' : 'legal-indent-2';
        const numberMatchCount = countSearchMatches(number, searchQuery);
        
        return (
          <p key={index} className={`legal-paragraph ${indent}`}>
            <span className="legal-section-number">{number}</span>
            <span className="ml-2">{parseInlineMarkdown(text, currentOffset + numberMatchCount)}</span>
          </p>
        );
      }

      // Detect section headings (ALL CAPS lines)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="legal-heading-section">
            {searchQuery ? highlightSearchTerm(trimmed, searchQuery, currentOffset, currentMatchIndex) : trimmed}
          </h3>
        );
      }

      // Regular paragraph - parse markdown
      return (
        <p key={index} className="legal-paragraph">
          {parseInlineMarkdown(trimmed, currentOffset)}
        </p>
      );
    });
  }, [content, searchQuery, currentMatchIndex, title]);

  // Calculate title offset (always 0 for title)
  const titleElement = useMemo(() => {
    if (!title) return null;
    return (
      <h2 className="legal-heading-main">
        {searchQuery ? highlightSearchTerm(title, searchQuery, 0, currentMatchIndex) : title}
      </h2>
    );
  }, [title, searchQuery, currentMatchIndex]);

  return (
    <div className="legal-document">
      {titleElement}
      <div className="legal-content">
        {formattedContent}
      </div>
    </div>
  );
}

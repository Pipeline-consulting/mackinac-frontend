import { useMemo, useEffect } from 'react';
import { highlightSearchTerm } from '@/utils/textHighlighter';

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
    
    const regex = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const allText = (title || '') + ' ' + content;
    const matches = allText.match(regex);
    onMatchesFound?.(matches?.length || 0);
  }, [searchQuery, content, title, onMatchesFound]);

  // Helper to parse inline markdown (bold)
  const parseInlineMarkdown = (text: string, searchQuery?: string): React.ReactNode => {
    // Parse **bold** syntax
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        const boldText = part.slice(2, -2);
        return <strong key={i}>{searchQuery ? highlightSearchTerm(boldText, searchQuery) : boldText}</strong>;
      }
      return searchQuery ? highlightSearchTerm(part, searchQuery) : part;
    });
  };

  const formattedContent = useMemo(() => {
    if (!content) return null;

    // Split content into paragraphs
    const paragraphs = content.split(/\n\n+/).filter(p => p.trim());

    return paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      
      // Detect rule numbers at start of line (e.g., "R 338.1234")
      const ruleNumberMatch = trimmed.match(/^(R\s+\d+(?:\.\d+)*)/);
      if (ruleNumberMatch) {
        const ruleNum = ruleNumberMatch[1];
        const rest = trimmed.substring(ruleNum.length).trim();
        return (
          <p key={index} className="legal-paragraph legal-rule-number">
            <span className="legal-section-number">
              {searchQuery ? highlightSearchTerm(ruleNum, searchQuery) : ruleNum}
            </span>
            {rest && <span className="ml-2">{parseInlineMarkdown(rest, searchQuery)}</span>}
          </p>
        );
      }

      // Detect numbered items like "(1)", "(a)", "(i)"
      const numberedMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (numberedMatch) {
        const number = numberedMatch[1];
        const text = numberedMatch[2];
        const indent = number.match(/\([0-9]+\)/) ? 'legal-indent-1' : 'legal-indent-2';
        return (
          <p key={index} className={`legal-paragraph ${indent}`}>
            <span className="legal-section-number">{number}</span>
            <span className="ml-2">{parseInlineMarkdown(text, searchQuery)}</span>
          </p>
        );
      }

      // Detect section headings (ALL CAPS lines)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="legal-heading-section">
            {searchQuery ? highlightSearchTerm(trimmed, searchQuery) : trimmed}
          </h3>
        );
      }

      // Regular paragraph - parse markdown
      return (
        <p key={index} className="legal-paragraph">
          {parseInlineMarkdown(trimmed, searchQuery)}
        </p>
      );
    });
  }, [content, searchQuery]);

  return (
    <div className="legal-document">
      {title && (
        <h2 className="legal-heading-main">
          {searchQuery ? highlightSearchTerm(title, searchQuery) : title}
        </h2>
      )}
      <div className="legal-content">
        {formattedContent}
      </div>
    </div>
  );
}

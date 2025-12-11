import { useMemo, useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { highlightSearchTerm } from '@/utils/textHighlighter';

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
    
    const regex = new RegExp(searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = allText.match(regex);
    onMatchesFound?.(matches?.length || 0);
  }, [searchQuery, content, title, onMatchesFound]);

  const formattedContent = useMemo(() => {
    if (!content) return null;

    const textContent = typeof content === 'string' ? content : content.content || '';
    const actInfo = content.act_info || {};
    const sectionNumber = content.start || content.section_number || '';
    const sectionTitle = content.title || title || '';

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

    // Split content into paragraphs
    const paragraphs = mainContent.split(/\n\n+/).filter(p => p.trim());

    const formattedParagraphs = paragraphs.map((paragraph, index) => {
      const trimmed = paragraph.trim();
      
      // Detect "Sec. X." prefix
      const secMatch = trimmed.match(/^(Sec\.\s+\d+\.)\s*(.+)/is);
      if (secMatch) {
        const secPrefix = secMatch[1];
        const rest = secMatch[2];
        return (
          <div key={index} className="mcl-section-content">
            <span className="mcl-sec-prefix">{secPrefix}</span>
            <span> {searchQuery ? highlightSearchTerm(rest, searchQuery) : rest}</span>
          </div>
        );
      }

      // Detect subsection markers like (a), (b), (1), (2), (i), (ii)
      const subsectionMatch = trimmed.match(/^(\([0-9a-z]+\))\s*(.+)/i);
      if (subsectionMatch) {
        const marker = subsectionMatch[1];
        const text = subsectionMatch[2];
        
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
            <span> {searchQuery ? highlightSearchTerm(text, searchQuery) : text}</span>
          </p>
        );
      }

      // Detect ALL CAPS headings (but not too long)
      if (trimmed === trimmed.toUpperCase() && trimmed.length < 100 && /[A-Z]/.test(trimmed)) {
        return (
          <h3 key={index} className="mcl-heading-centered">
            {searchQuery ? highlightSearchTerm(trimmed, searchQuery) : trimmed}
          </h3>
        );
      }

      // Regular paragraph
      return (
        <p key={index} className="mcl-section-content">
          {searchQuery ? highlightSearchTerm(trimmed, searchQuery) : trimmed}
        </p>
      );
    });

    return {
      actDescription: actInfo.act_description,
      actNumber: actInfo.act_number,
      sectionNumber,
      sectionTitle,
      paragraphs: formattedParagraphs,
      history: historyText,
      former: formerText,
      popular: popularText
    };
  }, [content, title, searchQuery]);

  if (!formattedContent) return null;

  // Helper to apply highlighting
  const highlight = (text: string) => searchQuery ? highlightSearchTerm(text, searchQuery) : text;

  return (
    <div className="mcl-document">
      {/* Act Title */}
      {formattedContent.actDescription && (
        <h1 className="mcl-title">
          {highlight(formattedContent.actDescription)}
        </h1>
      )}
      
      {/* Act Number */}
      {formattedContent.actNumber && (
        <p className="mcl-act-info">
          {highlight(formattedContent.actNumber)}
        </p>
      )}

      {/* Section Header */}
      {formattedContent.sectionNumber && (
        <h2 className="mcl-section-header">
          <span className="mcl-section-number">{formattedContent.sectionNumber}</span>
          {formattedContent.sectionTitle && (
            <span> {highlight(formattedContent.sectionTitle)}</span>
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
              <p>{highlight(formattedContent.history)}</p>
            </div>
          )}
        </div>
      )}

      {/* Former Section */}
      {formattedContent.former && (
        <div className="mcl-former">
          <span className="font-semibold">Former:</span> {highlight(formattedContent.former)}
        </div>
      )}

      {/* Popular Name */}
      {formattedContent.popular && (
        <div className="mcl-former">
          <span className="font-semibold">Popular name:</span> {highlight(formattedContent.popular)}
        </div>
      )}
    </div>
  );
}

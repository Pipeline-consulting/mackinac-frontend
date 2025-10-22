import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SmartTable } from './SmartTable';

interface ParsedTableData {
  headers: string[];
  rows: string[][];
}

interface ContentParserProps {
  content: string;
  className?: string;
  searchQuery?: string;
  currentMatchIndex?: number;
  onMatchesFound?: (count: number) => void;
}

export function ContentParser({ 
  content, 
  className = "prose prose-base max-w-none",
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound
}: ContentParserProps) {
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [highlightedContent, setHighlightedContent] = React.useState(content);

  React.useEffect(() => {
    if (!searchQuery || !content) {
      setHighlightedContent(content);
      onMatchesFound?.(0);
      return;
    }

    // Find all matches
    const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const matches = content.match(regex);
    const matchCount = matches ? matches.length : 0;
    
    onMatchesFound?.(matchCount);

    if (matchCount === 0) {
      setHighlightedContent(content);
      return;
    }

    // Highlight matches
    let matchIndex = 0;
    const highlighted = content.replace(regex, (match) => {
      const isCurrent = matchIndex === currentMatchIndex;
      matchIndex++;
      const bgClass = isCurrent ? 'bg-yellow-400' : 'bg-yellow-200';
      const id = isCurrent ? 'current-search-match' : '';
      return `<mark class="${bgClass}" ${id ? `id="${id}"` : ''}>${match}</mark>`;
    });

    setHighlightedContent(highlighted);
  }, [content, searchQuery, currentMatchIndex, onMatchesFound]);

  // Auto-scroll to current match
  React.useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      setTimeout(() => {
        const currentMatch = document.getElementById('current-search-match');
        if (currentMatch) {
          currentMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 100);
    }
  }, [currentMatchIndex, searchQuery]);

  const parseStructuredContent = (text: string): { tables: ParsedTableData[], remainingContent: string } => {
    // Disable table parsing - just return original content
    return { tables: [], remainingContent: text.trim() };
  };

  const { tables, remainingContent } = parseStructuredContent(content);

  return (
    <div ref={contentRef}>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <div className={`${className} whitespace-pre-line`}>
          {searchQuery ? (
            <div dangerouslySetInnerHTML={{ __html: highlightedContent }} />
          ) : (
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {remainingContent}
            </ReactMarkdown>
          )}
        </div>
      )}
    </div>
  );
}
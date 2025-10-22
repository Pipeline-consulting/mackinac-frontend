import React, { useMemo, useEffect } from 'react';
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
  preserveStructure?: boolean;
}

interface HighlightPart {
  text: string;
  isMatch: boolean;
  isCurrent: boolean;
}

function JSONHighlighter({ 
  content, 
  searchQuery, 
  currentMatchIndex,
  onMatchesFound 
}: {
  content: string;
  searchQuery: string;
  currentMatchIndex: number;
  onMatchesFound?: (count: number) => void;
}) {
  const parts = useMemo(() => {
    if (!searchQuery) return [{ text: content, isMatch: false, isCurrent: false }];
    
    const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const matches = content.match(regex);
    onMatchesFound?.(matches?.length || 0);
    
    const parts: HighlightPart[] = [];
    let lastIndex = 0;
    let matchIndex = 0;
    
    content.replace(regex, (match, offset) => {
      // Add text before match
      if (offset > lastIndex) {
        parts.push({ text: content.slice(lastIndex, offset), isMatch: false, isCurrent: false });
      }
      // Add match
      parts.push({ 
        text: match, 
        isMatch: true, 
        isCurrent: matchIndex === currentMatchIndex 
      });
      matchIndex++;
      lastIndex = offset + match.length;
      return match;
    });
    
    // Add remaining text
    if (lastIndex < content.length) {
      parts.push({ text: content.slice(lastIndex), isMatch: false, isCurrent: false });
    }
    
    return parts;
  }, [content, searchQuery, currentMatchIndex, onMatchesFound]);
  
  useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      setTimeout(() => {
        const currentEl = document.querySelector('[data-current-match="true"]');
        currentEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
  }, [currentMatchIndex, searchQuery]);
  
  return (
    <pre className="whitespace-pre-wrap break-words font-mono text-base bg-card border border-border py-3 px-3 rounded-lg my-4 leading-relaxed text-left w-full box-border overflow-hidden">
      {parts.map((part, idx) => {
        if (!part.isMatch) return <React.Fragment key={idx}>{part.text}</React.Fragment>;
        
        return (
          <span
            key={idx}
            data-current-match={part.isCurrent}
            className={`${
              part.isCurrent 
                ? 'bg-yellow-400 dark:bg-yellow-600' 
                : 'bg-yellow-200 dark:bg-yellow-800'
            } px-0.5 rounded`}
          >
            {part.text}
          </span>
        );
      })}
    </pre>
  );
}

export function ContentParser({ 
  content, 
  className = "prose prose-base max-w-none",
  searchQuery = "",
  currentMatchIndex = 0,
  onMatchesFound,
  preserveStructure = false
}: ContentParserProps) {
  const contentRef = React.useRef<HTMLDivElement>(null);
  const [highlightedContent, setHighlightedContent] = React.useState(content);

  // Detect if content is JSON
  const isJSON = useMemo(() => {
    if (preserveStructure) return true;
    const trimmed = content.trim();
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }, [content, preserveStructure]);

  React.useEffect(() => {
    // Skip this effect for JSON content - JSONHighlighter handles it
    if (isJSON && searchQuery) {
      return;
    }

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

    // Preserve line breaks by converting them to <br> tags first
    let processedContent = content.replace(/\n/g, '<br>');
    
    // Highlight matches
    let matchIndex = 0;
    const highlighted = processedContent.replace(regex, (match) => {
      const isCurrent = matchIndex === currentMatchIndex;
      matchIndex++;
      const bgClass = isCurrent ? 'bg-yellow-400 dark:bg-yellow-600' : 'bg-yellow-200 dark:bg-yellow-800';
      const id = isCurrent ? 'current-search-match' : '';
      return `<mark class="${bgClass} px-0.5 rounded" ${id ? `id="${id}"` : ''}>${match}</mark>`;
    });

    setHighlightedContent(highlighted);
  }, [content, searchQuery, currentMatchIndex, onMatchesFound, isJSON]);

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

  // For JSON content with search, use CSS-based highlighting to preserve structure
  if (isJSON && searchQuery) {
    return (
      <div ref={contentRef}>
        <JSONHighlighter 
          content={content} 
          searchQuery={searchQuery}
          currentMatchIndex={currentMatchIndex}
          onMatchesFound={onMatchesFound}
        />
      </div>
    );
  }

  return (
    <div ref={contentRef}>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <div className={className}>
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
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
  const matchIndexRef = React.useRef(0);
  const [highlightedContent, setHighlightedContent] = React.useState(content);

  // Detect if content is JSON
  const isJSON = useMemo(() => {
    if (preserveStructure) return true;
    const trimmed = content.trim();
    
    // Check for markdown indicators - if found, NOT JSON
    const hasMarkdownIndicators = 
      /^#{1,6}\s/.test(trimmed) ||        // Headers (# ## ###)
      /\*\*[^*]+\*\*/.test(trimmed) ||    // Bold (**text**)
      /^[-*]\s/m.test(trimmed) ||         // Bullet lists
      /^\d+\.\s/m.test(trimmed);          // Numbered lists
    
    if (hasMarkdownIndicators) return false;
    
    // Only check JSON if starts with JSON delimiters
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        JSON.parse(trimmed);
        console.log('[ContentParser] Content detected as JSON, searchQuery:', searchQuery);
        return true;
      } catch {
        return false;
      }
    }
    console.log('[ContentParser] Content detected as MARKDOWN, searchQuery:', searchQuery);
    return false;
  }, [content, preserveStructure, searchQuery]);

  React.useEffect(() => {
    // For JSON content, JSONHighlighter handles everything
    if (isJSON && searchQuery) {
      return;
    }

    if (!searchQuery || !content) {
      onMatchesFound?.(0);
      return;
    }

    // Count matches for callback
    const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const matches = content.match(regex);
    const matchCount = matches ? matches.length : 0;
    
    onMatchesFound?.(matchCount);
  }, [content, searchQuery, onMatchesFound, isJSON]);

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
  if (isJSON) {
    if (searchQuery) {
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
        <pre className="whitespace-pre-wrap break-words font-mono text-base bg-card border border-border py-3 px-3 rounded-lg my-4 leading-relaxed text-left w-full box-border overflow-hidden">
          {content}
        </pre>
      </div>
    );
  }

  // Reset match counter before rendering
  React.useLayoutEffect(() => {
    if (searchQuery) {
      matchIndexRef.current = 0;
    }
  }, [searchQuery, currentMatchIndex]);

  // Helper function to highlight text
  const highlightText = (text: string) => {
    if (!searchQuery || typeof text !== 'string') return text;
    
    const regex = new RegExp(`(${searchQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts: { text: string; isMatch: boolean }[] = [];
    let lastIndex = 0;
    
    const matches = Array.from(text.matchAll(regex));
    
    matches.forEach((match) => {
      const matchStart = match.index!;
      const matchEnd = matchStart + match[0].length;
      
      if (matchStart > lastIndex) {
        parts.push({ text: text.slice(lastIndex, matchStart), isMatch: false });
      }
      
      parts.push({ text: match[0], isMatch: true });
      lastIndex = matchEnd;
    });
    
    if (lastIndex < text.length) {
      parts.push({ text: text.slice(lastIndex), isMatch: false });
    }
    
    if (parts.length === 0) return text;
    
    return (
      <>
        {parts.map((part, i) => {
          if (!part.isMatch) return <React.Fragment key={i}>{part.text}</React.Fragment>;
          
          const matchIdx = matchIndexRef.current;
          const isCurrent = matchIdx === currentMatchIndex;
          matchIndexRef.current++;
          
          return (
            <mark
              key={i}
              data-match-index={matchIdx}
              style={{
                backgroundColor: isCurrent ? 'rgb(250 204 21)' : 'rgb(254 240 138)',
                padding: '0 0.125rem',
                borderRadius: '0.125rem'
              }}
              id={isCurrent ? 'current-search-match' : undefined}
            >
              {part.text}
            </mark>
          );
        })}
      </>
    );
  };

  // Custom renderers that intercept text content in various elements
  const markdownComponents = useMemo(() => {
    if (!searchQuery) return {};
    
    const textWrapper = (children: any) => {
      if (typeof children === 'string') {
        return highlightText(children);
      }
      if (Array.isArray(children)) {
        return children.map((child, idx) => 
          typeof child === 'string' ? <React.Fragment key={idx}>{highlightText(child)}</React.Fragment> : child
        );
      }
      return children;
    };
    
    return {
      p: ({ children, ...props }: any) => <p {...props}>{textWrapper(children)}</p>,
      li: ({ children, ...props }: any) => <li {...props}>{textWrapper(children)}</li>,
      h1: ({ children, ...props }: any) => <h1 {...props}>{textWrapper(children)}</h1>,
      h2: ({ children, ...props }: any) => <h2 {...props}>{textWrapper(children)}</h2>,
      h3: ({ children, ...props }: any) => <h3 {...props}>{textWrapper(children)}</h3>,
      h4: ({ children, ...props }: any) => <h4 {...props}>{textWrapper(children)}</h4>,
      h5: ({ children, ...props }: any) => <h5 {...props}>{textWrapper(children)}</h5>,
      h6: ({ children, ...props }: any) => <h6 {...props}>{textWrapper(children)}</h6>,
      td: ({ children, ...props }: any) => <td {...props}>{textWrapper(children)}</td>,
      th: ({ children, ...props }: any) => <th {...props}>{textWrapper(children)}</th>,
      strong: ({ children, ...props }: any) => <strong {...props}>{textWrapper(children)}</strong>,
      em: ({ children, ...props }: any) => <em {...props}>{textWrapper(children)}</em>,
      code: ({ children, ...props }: any) => <code {...props}>{textWrapper(children)}</code>,
      blockquote: ({ children, ...props }: any) => <blockquote {...props}>{textWrapper(children)}</blockquote>,
    };
  }, [searchQuery, currentMatchIndex]);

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

  return (
    <div ref={contentRef}>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <div className={className}>
          <ReactMarkdown 
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {remainingContent}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}
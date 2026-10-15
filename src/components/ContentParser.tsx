import React, { useMemo, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { SmartTable } from './SmartTable';
import { DocumentLinkWrapper } from './DocumentLinkWrapper';
import { BILL_NEW_HREF, BILL_STRIKE_HREF } from '@/utils/formatBillDocument';

const MATCH_CLASS = 'bg-yellow-200 dark:bg-yellow-900';
const CURRENT_MATCH_CLASS = 'bg-amber-400 dark:bg-amber-600';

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
        const currentEl = document.querySelector(`[data-search-match="${currentMatchIndex}"]`);
        currentEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 50);
    }
  }, [currentMatchIndex, searchQuery]);
  
  return (
    <pre className="whitespace-pre-wrap break-words font-mono text-base bg-card border border-border py-3 px-3 rounded-lg my-4 leading-relaxed text-left w-full box-border overflow-hidden">
      {parts.map((part, idx) => {
        if (!part.isMatch) return <React.Fragment key={idx}>{part.text}</React.Fragment>;
        
        return (
          <mark
            key={idx}
            data-search-match={idx}
            className={`${
              part.isCurrent 
                ? 'bg-amber-400 dark:bg-amber-600' 
                : 'bg-yellow-200 dark:bg-yellow-900'
            } px-0.5 rounded`}
          >
            {part.text}
          </mark>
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

    // Count the marks shown, not matches in the markdown source, which also
    // holds link targets and escape characters.
    onMatchesFound?.(contentRef.current?.querySelectorAll('mark[data-search-match]').length ?? 0);
  }, [content, searchQuery, onMatchesFound, isJSON]);

  // Marks are numbered as React renders them, which is not document order (a
  // paragraph numbers its own text before its bold or struck children), so the
  // current match and the scroll target did not line up. Renumber them in
  // document order once they are in the DOM.
  React.useLayoutEffect(() => {
    if (isJSON || !searchQuery) return;
    contentRef.current?.querySelectorAll<HTMLElement>('mark[data-search-match]').forEach((mark, i) => {
      mark.dataset.searchMatch = String(i);
      mark.className = i === currentMatchIndex ? CURRENT_MATCH_CLASS : MATCH_CLASS;
    });
  });

  // Auto-scroll to current match
  React.useEffect(() => {
    if (searchQuery && currentMatchIndex >= 0) {
      setTimeout(() => {
        const currentMatch = contentRef.current?.querySelector(`[data-search-match="${currentMatchIndex}"]`);
        if (currentMatch) {
          currentMatch.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 50);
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
          if (!part.isMatch) return <span key={i}>{part.text}</span>;
          
          const matchIdx = matchIndexRef.current;
          const isCurrent = matchIdx === currentMatchIndex;
          matchIndexRef.current++;
          
          return (
            <mark
              key={i}
              data-search-match={matchIdx}
              className={isCurrent ? CURRENT_MATCH_CLASS : MATCH_CLASS}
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
    // Bill text marks struck and new amendment text as links to these two
    // addresses (formatBillDocument); every other link renders as before.
    const billMarkLink = (wrap: (children: any) => any) =>
      ({ node, href, children, ...props }: any) => {
        if (href === BILL_STRIKE_HREF) return <del>{wrap(children)}</del>;
        if (href === BILL_NEW_HREF) return <strong>{wrap(children)}</strong>;
        return <a href={href} {...props}>{children}</a>;
      };

    if (!searchQuery) return { a: billMarkLink((children: any) => children) };

    const textWrapper = (children: any) => {
      if (typeof children === 'string') {
        return highlightText(children);
      }
      if (Array.isArray(children)) {
        return children.map((child, idx) => 
          typeof child === 'string' ? <span key={idx}>{highlightText(child)}</span> : child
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
      del: ({ children, ...props }: any) => <del {...props}>{textWrapper(children)}</del>,
      a: billMarkLink(textWrapper),
      code: ({ children, ...props }: any) => <code {...props}>{textWrapper(children)}</code>,
      blockquote: ({ children, ...props }: any) => <blockquote {...props}>{textWrapper(children)}</blockquote>,
    };
  }, [searchQuery, currentMatchIndex]);

  return (
    <div ref={contentRef}>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <DocumentLinkWrapper className={className}>
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={markdownComponents}
          >
            {remainingContent}
          </ReactMarkdown>
        </DocumentLinkWrapper>
      )}
    </div>
  );
}
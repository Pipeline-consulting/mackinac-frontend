import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface MarkdownRendererProps {
  content: string;
  className?: string;
}

export function MarkdownRenderer({ content, className = "text-sm prose prose-sm max-w-none dark:prose-invert" }: MarkdownRendererProps) {
  return (
    <div className={className}>
      <ReactMarkdown 
        remarkPlugins={[remarkGfm]} 
        components={{
          // Customize code blocks
          code: ({ node, className, children, ...props }: any) => {
            const match = /language-(\w+)/.exec(className || '');
            const isInline = !match;
            
            if (isInline) {
              return (
                <code className="bg-muted px-1.5 py-0.5 rounded text-xs font-mono" {...props}>
                  {children}
                </code>
              );
            }
            
            return (
              <div className="my-3">
                <pre className="bg-muted p-3 rounded-lg overflow-x-auto">
                  <code className="text-xs font-mono" {...props}>
                    {children}
                  </code>
                </pre>
              </div>
            );
          },
          // Customize paragraphs
          p: ({ children, ...props }) => (
            <p className="mb-2 last:mb-0 leading-relaxed" {...props}>
              {children}
            </p>
          ),
          // Customize lists
          ul: ({ children, ...props }) => (
            <ul className="ml-4 mb-2 space-y-1" {...props}>
              {children}
            </ul>
          ),
          ol: ({ children, ...props }) => (
            <ol className="ml-4 mb-2 space-y-1" {...props}>
              {children}
            </ol>
          ),
          li: ({ children, ...props }) => (
            <li className="text-sm" {...props}>
              {children}
            </li>
          ),
          // Customize headings
          h1: ({ children, ...props }) => (
            <h1 className="text-base font-bold mb-2" {...props}>
              {children}
            </h1>
          ),
          h2: ({ children, ...props }) => (
            <h2 className="text-sm font-semibold mb-1" {...props}>
              {children}
            </h2>
          ),
          h3: ({ children, ...props }) => (
            <h3 className="text-sm font-semibold mb-1" {...props}>
              {children}
            </h3>
          )
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
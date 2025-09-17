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
}

export function ContentParser({ content, className = "prose prose-sm max-w-none text-sm" }: ContentParserProps) {
  const parseStructuredContent = (text: string): { tables: ParsedTableData[], remainingContent: string } => {
    // Disable table parsing - just return original content
    return { tables: [], remainingContent: text.trim() };
  };

  const { tables, remainingContent } = parseStructuredContent(content);

  return (
    <div>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <div className={className}>
          <ReactMarkdown remarkPlugins={[remarkGfm]}>
            {remainingContent}
          </ReactMarkdown>
        </div>
      )}
    </div>
  );
}
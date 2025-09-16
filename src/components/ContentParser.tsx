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
    const tables: ParsedTableData[] = [];
    let remainingContent = text;

    // Pattern 1: Key provisions with rule numbers (R XXX.XXXX format)
    const keyProvisionsPattern = /Key provisions include:\s*((?:\n\n[^:\n]+:\s*\n\nR \d+\.\d+[^]*?(?=\n\n[^:\n]+:|$))+)/i;
    const match = remainingContent.match(keyProvisionsPattern);
    
    if (match) {
      const provisionsText = match[1];
      const provisionPattern = /([^:\n]+):\s*\n\n(R \d+\.\d+)\s+([^]*?)(?=\n\n[^:\n]+:|$)/g;
      
      const headers = ['Provision Type', 'Rule Number', 'Description'];
      const rows: string[][] = [];
      
      let provisionMatch;
      while ((provisionMatch = provisionPattern.exec(provisionsText)) !== null) {
        const [, provisionType, ruleNumber, description] = provisionMatch;
        rows.push([
          provisionType.trim(),
          ruleNumber.trim(),
          description.trim().replace(/\n/g, ' ')
        ]);
      }
      
      if (rows.length > 0) {
        tables.push({ headers, rows });
        remainingContent = remainingContent.replace(match[0], '');
      }
    }

    // Pattern 2: Simple key-value pairs with colons
    const keyValuePattern = /(?:^|\n\n)((?:[^:\n]+:[^]*?(?=\n\n[^:\n]+:|$))+)/gm;
    let kvMatch;
    while ((kvMatch = keyValuePattern.exec(remainingContent)) !== null) {
      const kvText = kvMatch[1];
      const pairs = kvText.split(/\n\n(?=[^:\n]+:)/).filter(pair => pair.includes(':'));
      
      if (pairs.length >= 3) { // Only create table if we have multiple pairs
        const headers = ['Category', 'Details'];
        const rows: string[][] = [];
        
        pairs.forEach(pair => {
          const colonIndex = pair.indexOf(':');
          if (colonIndex > 0) {
            const key = pair.substring(0, colonIndex).trim();
            const value = pair.substring(colonIndex + 1).trim().replace(/\n/g, ' ');
            rows.push([key, value]);
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(kvMatch[0], '');
        }
      }
    }

    return { tables, remainingContent: remainingContent.trim() };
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
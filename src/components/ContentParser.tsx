import React from 'react';
import { SmartTable } from './SmartTable';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ParsedTableData {
  headers: string[];
  rows: string[][];
}

interface ContentParserProps {
  content: string;
  className?: string;
  sources?: any[];
  metadata?: any;
}

export function ContentParser({ content, className = "prose prose-sm max-w-none text-sm", sources, metadata }: ContentParserProps) {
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

    // Pattern 2: Regulatory citations (MCL, Section, Rule patterns)
    const citationPattern = /(?:^|\n)((?:(?:MCL|Section|Rule|R\.?)\s+\d+[.\d]*[A-Za-z]*[^]*?(?=\n(?:MCL|Section|Rule|R\.?)\s+\d+|$))+)/gm;
    let citationMatch;
    while ((citationMatch = citationPattern.exec(remainingContent)) !== null) {
      const citationText = citationMatch[1];
      const citations = citationText.split(/\n(?=(?:MCL|Section|Rule|R\.?)\s+\d+)/).filter(c => c.trim());
      
      if (citations.length >= 2) {
        const headers = ['Citation', 'Description'];
        const rows: string[][] = [];
        
        citations.forEach(citation => {
          const match = citation.match(/^((?:MCL|Section|Rule|R\.?)\s+\d+[.\d]*[A-Za-z]*)\s*(.*)$/s);
          if (match) {
            const [, citationRef, description] = match;
            rows.push([citationRef.trim(), description.trim().replace(/\n/g, ' ')]);
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(citationMatch[0], '');
        }
      }
    }

    // Pattern 3: Penalty/Fine information
    const penaltyPattern = /(?:penalties|fines|violations|sanctions)[^]*?(?:\$[\d,]+|\d+\s+(?:days?|months?|years?))[^]*?(?=\n\n|$)/gi;
    let penaltyMatch;
    while ((penaltyMatch = penaltyPattern.exec(remainingContent)) !== null) {
      const penaltyText = penaltyMatch[0];
      const fineMatches = penaltyText.match(/\$[\d,]+(?:\.\d+)?/g);
      const timeMatches = penaltyText.match(/\d+\s+(?:days?|months?|years?)/g);
      
      if ((fineMatches && fineMatches.length > 1) || (timeMatches && timeMatches.length > 1) || (fineMatches && timeMatches)) {
        const headers = ['Violation Level', 'Fine', 'Prison Term'];
        const rows: string[][] = [];
        
        // Extract structured penalty information
        const levels = penaltyText.match(/(?:first|second|third|subsequent|misdemeanor|felony)[^]*?(?=(?:first|second|third|subsequent|misdemeanor|felony)|$)/gi);
        if (levels && levels.length > 1) {
          levels.forEach((level, index) => {
            const fine = level.match(/\$[\d,]+(?:\.\d+)?/)?.[0] || 'Not specified';
            const time = level.match(/\d+\s+(?:days?|months?|years?)/)?.[0] || 'Not specified';
            const levelName = level.match(/^(first|second|third|subsequent|misdemeanor|felony)/i)?.[1] || `Level ${index + 1}`;
            rows.push([levelName, fine, time]);
          });
          
          if (rows.length > 0) {
            tables.push({ headers, rows });
            remainingContent = remainingContent.replace(penaltyMatch[0], '');
          }
        }
      }
    }

    // Pattern 4: Timeline/Date patterns
    const timelinePattern = /(?:timeline|schedule|dates|deadlines)[^]*?(?:\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})[^]*?(?=\n\n|$)/gi;
    let timelineMatch;
    while ((timelineMatch = timelinePattern.exec(remainingContent)) !== null) {
      const timelineText = timelineMatch[0];
      const dateMatches = timelineText.match(/(?:\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})/g);
      
      if (dateMatches && dateMatches.length >= 2) {
        const headers = ['Date', 'Event/Milestone'];
        const rows: string[][] = [];
        
        // Extract events with dates
        const events = timelineText.split(/(?=\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2})/);
        events.forEach(event => {
          const dateMatch = event.match(/^(\d{1,2}\/\d{1,2}\/\d{2,4}|\d{4}-\d{2}-\d{2}|(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4})/);
          if (dateMatch) {
            const date = dateMatch[1];
            const description = event.replace(dateMatch[0], '').trim().replace(/\n/g, ' ');
            if (description) {
              rows.push([date, description]);
            }
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(timelineMatch[0], '');
        }
      }
    }

    // Pattern 5: Simple key-value pairs with colons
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

  // Create metadata table if sources are provided
  const metadataTables: ParsedTableData[] = [];
  if (sources && sources.length > 0) {
    const headers = ['Source', 'Relevance', 'Content Preview'];
    const rows = sources.map((source: any, index: number) => [
      `${index + 1}. ${source.title || 'Untitled'}`,
      source.score ? `${(source.score * 100).toFixed(1)}%` : 'N/A',
      source.content ? `${source.content.slice(0, 100)}...` : 'No preview available'
    ]);
    metadataTables.push({ headers, rows });
  }

  return (
    <div>
      {tables.map((table, index) => (
        <div key={index} className="mb-6">
          <SmartTable data={table} />
        </div>
      ))}
      {remainingContent && (
        <MarkdownRenderer content={remainingContent} className={className} />
      )}
      {metadataTables.map((table, index) => (
        <details key={`metadata-${index}`} className="mt-4 group">
          <summary className="cursor-pointer list-none">
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors">
              <div className="w-4 h-4 flex items-center justify-center">
                <div className="w-0 h-0 border-l-[6px] border-l-blue-600 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent transition-transform group-open:rotate-90"></div>
              </div>
              <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                📚 {sources?.length} source{sources && sources.length > 1 ? 's' : ''}
              </span>
            </div>
          </summary>
          <div className="mt-2">
            <SmartTable data={table} />
          </div>
        </details>
      ))}
    </div>
  );
}
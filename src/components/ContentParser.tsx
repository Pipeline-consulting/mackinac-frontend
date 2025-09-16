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

    // Pattern 1: Crime/Legal Information - Life Imprisonment and similar
    const crimePattern = /(?:Key Crimes Punishable by Life Imprisonment|Life Imprisonment Crimes|Crimes Punishable by Life|Key Crimes):\s*\n\n((?:(?:\d+\.|\*|\-)\s*[^]*?(?=\n\n(?:\d+\.|\*|\-)|$))+)/i;
    const crimeMatch = remainingContent.match(crimePattern);
    
    if (crimeMatch) {
      const crimesText = crimeMatch[1];
      const crimeItems = crimesText.split(/\n\n(?=(?:\d+\.|\*|\-))/);
      
      if (crimeItems.length >= 2) {
        const headers = ['Crime', 'Description'];
        const rows: string[][] = [];
        
        crimeItems.forEach(item => {
          const cleanItem = item.replace(/^(?:\d+\.|\*|\-)\s*/, '').trim();
          if (cleanItem) {
            // Split on first dash or colon if present for crime name vs description
            const dashIndex = cleanItem.indexOf(' - ');
            const colonIndex = cleanItem.indexOf(': ');
            const splitIndex = dashIndex > 0 ? dashIndex : (colonIndex > 0 ? colonIndex : -1);
            
            if (splitIndex > 0) {
              const crime = cleanItem.substring(0, splitIndex).trim();
              const description = cleanItem.substring(splitIndex + (dashIndex > 0 ? 3 : 2)).trim();
              rows.push([crime, description]);
            } else {
              rows.push([cleanItem, '']);
            }
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(crimeMatch[0], '');
        }
      }
    }

    // Pattern 2: Penalty Structure Pattern
    const penaltyPattern = /(?:Penalties|Punishments|Sentences):\s*\n\n((?:(?:\d+\.|\*|\-)\s*[^]*?(?=\n\n(?:\d+\.|\*|\-)|$))+)/i;
    const penaltyMatch = remainingContent.match(penaltyPattern);
    
    if (penaltyMatch) {
      const penaltiesText = penaltyMatch[1];
      const penaltyItems = penaltiesText.split(/\n\n(?=(?:\d+\.|\*|\-))/);
      
      if (penaltyItems.length >= 2) {
        const headers = ['Offense', 'Penalty'];
        const rows: string[][] = [];
        
        penaltyItems.forEach(item => {
          const cleanItem = item.replace(/^(?:\d+\.|\*|\-)\s*/, '').trim();
          if (cleanItem) {
            const dashIndex = cleanItem.indexOf(' - ');
            const colonIndex = cleanItem.indexOf(': ');
            const splitIndex = dashIndex > 0 ? dashIndex : (colonIndex > 0 ? colonIndex : -1);
            
            if (splitIndex > 0) {
              const offense = cleanItem.substring(0, splitIndex).trim();
              const penalty = cleanItem.substring(splitIndex + (dashIndex > 0 ? 3 : 2)).trim();
              rows.push([offense, penalty]);
            } else {
              // Look for penalty amounts in the text
              const penaltyRegex = /(\$[\d,]+|\d+\s*(?:years?|months?|days?)|life imprisonment|death penalty)/i;
              const penaltyMatch = cleanItem.match(penaltyRegex);
              if (penaltyMatch) {
                const beforePenalty = cleanItem.substring(0, penaltyMatch.index).trim();
                const penalty = penaltyMatch[0];
                rows.push([beforePenalty || cleanItem, penalty]);
              } else {
                rows.push([cleanItem, '']);
              }
            }
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(penaltyMatch[0], '');
        }
      }
    }

    // Pattern 3: Administrative Rules Pattern (handles multi-line format)
    const adminRulesPattern = /(?:Key Administrative Rules[^]*?)\n\n((?:[^:\n]+:\s*\n+\s*R\s+\d+\.\d+[^]*?(?=\n\n[^:\n]+:|$))+)/i;
    const adminMatch = remainingContent.match(adminRulesPattern);
    
    if (adminMatch) {
      const rulesText = adminMatch[1];
      // Match: Rule Category: \n\n R XXX.XXXX to R XXX.XXXX \n : Description
      const rulePattern = /([^:\n]+):\s*\n+\s*(R\s+\d+\.\d+(?:\s+to\s+R\s+\d+\.\d+)?)\s*\n\s*:\s*([^]*?)(?=\n\n[^:\n]+:|$)/g;
      
      const headers = ['Rule Category', 'Rule Numbers', 'Description'];
      const rows: string[][] = [];
      
      let ruleMatch;
      while ((ruleMatch = rulePattern.exec(rulesText)) !== null) {
        const [, category, ruleNumbers, description] = ruleMatch;
        rows.push([
          category.trim(),
          ruleNumbers.trim(),
          description.trim().replace(/\n+/g, ' ').replace(/\s+/g, ' ')
        ]);
      }
      
      if (rows.length > 0) {
        tables.push({ headers, rows });
        remainingContent = remainingContent.replace(adminMatch[0], '');
      }
    }

    // Pattern 4: Key provisions with rule numbers (R XXX.XXXX format)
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

    // Pattern 5: Statutory Citations Pattern
    const statutePattern = /(?:Statutes|Statutory References|Legal Citations):\s*\n\n((?:(?:\d+\.|\*|\-)\s*[^]*?(?=\n\n(?:\d+\.|\*|\-)|$))+)/i;
    const statuteMatch = remainingContent.match(statutePattern);
    
    if (statuteMatch) {
      const statutesText = statuteMatch[1];
      const statuteItems = statutesText.split(/\n\n(?=(?:\d+\.|\*|\-))/);
      
      if (statuteItems.length >= 2) {
        const headers = ['Statute', 'Description'];
        const rows: string[][] = [];
        
        statuteItems.forEach(item => {
          const cleanItem = item.replace(/^(?:\d+\.|\*|\-)\s*/, '').trim();
          if (cleanItem) {
            // Look for statute patterns like MCL 123.456 or Section X.Y
            const statuteRegex = /(MCL\s+\d+\.\d+|Section\s+\d+\.\d+|§\s*\d+\.\d+)/i;
            const statuteMatch = cleanItem.match(statuteRegex);
            
            if (statuteMatch) {
              const statute = statuteMatch[0];
              const description = cleanItem.replace(statuteRegex, '').replace(/^[\s\-:]+/, '').trim();
              rows.push([statute, description]);
            } else {
              const dashIndex = cleanItem.indexOf(' - ');
              const colonIndex = cleanItem.indexOf(': ');
              const splitIndex = dashIndex > 0 ? dashIndex : (colonIndex > 0 ? colonIndex : -1);
              
              if (splitIndex > 0) {
                const statute = cleanItem.substring(0, splitIndex).trim();
                const description = cleanItem.substring(splitIndex + (dashIndex > 0 ? 3 : 2)).trim();
                rows.push([statute, description]);
              } else {
                rows.push([cleanItem, '']);
              }
            }
          }
        });
        
        if (rows.length > 0) {
          tables.push({ headers, rows });
          remainingContent = remainingContent.replace(statuteMatch[0], '');
        }
      }
    }

    // Pattern 6: Simple key-value pairs with colons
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
import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Button } from './ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';
import { TableIcon, FileText, Download } from 'lucide-react';
import { enhanceContentWithTables, shouldUseTableView } from '../utils/tableDetection';

interface EnhancedMarkdownProps {
  content: string;
  className?: string;
}

// Custom table component for ReactMarkdown
const MarkdownTable = ({ children, ...props }: React.TableHTMLAttributes<HTMLTableElement>) => {
  return (
    <div className="my-4 rounded-lg border bg-background overflow-hidden">
      <Table {...props} className="w-full">
        {children}
      </Table>
    </div>
  );
};

const MarkdownTableHeader = ({ children, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <TableHeader {...props}>
    {children}
  </TableHeader>
);

const MarkdownTableBody = ({ children, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) => (
  <TableBody {...props}>
    {children}
  </TableBody>
);

const MarkdownTableRow = ({ children, ...props }: React.HTMLAttributes<HTMLTableRowElement>) => (
  <TableRow {...props} className="border-b hover:bg-muted/50">
    {children}
  </TableRow>
);

const MarkdownTableCell = ({ children, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) => (
  <TableCell {...props} className="p-3 text-sm">
    {children}
  </TableCell>
);

const MarkdownTableHead = ({ children, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) => (
  <TableHead {...props} className="p-3 font-semibold bg-muted/30">
    {children}
  </TableHead>
);

export function EnhancedMarkdown({ content, className = "" }: EnhancedMarkdownProps) {
  const [viewMode, setViewMode] = useState<string>('enhanced');
  const hasTableData = shouldUseTableView(content);
  const enhancedContent = enhanceContentWithTables(content);
  
  // Export table data as CSV
  const exportAsCSV = () => {
    // Extract table data from enhanced content
    const tableRegex = /\|(.+)\|/g;
    const lines = enhancedContent.match(tableRegex);
    
    if (!lines) return;
    
    const csvContent = lines
      .filter(line => !line.includes('---')) // Remove separator lines
      .map(line => line.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()).join(','))
      .join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'regulation-data.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentContent = viewMode === 'enhanced' ? enhancedContent : content;

  return (
    <div className={`space-y-4 ${className}`}>
      {hasTableData && (
        <div className="flex justify-between items-center">
          <ToggleGroup 
            type="single" 
            value={viewMode} 
            onValueChange={(value) => value && setViewMode(value)}
            className="bg-muted rounded-lg p-1"
          >
            <ToggleGroupItem 
              value="enhanced" 
              aria-label="Enhanced view with tables"
              className="data-[state=on]:bg-background data-[state=on]:shadow-sm"
            >
              <TableIcon className="h-4 w-4 mr-2" />
              Enhanced
            </ToggleGroupItem>
            <ToggleGroupItem 
              value="original" 
              aria-label="Original text view"
              className="data-[state=on]:bg-background data-[state=on]:shadow-sm"
            >
              <FileText className="h-4 w-4 mr-2" />
              Original
            </ToggleGroupItem>
          </ToggleGroup>
          
          {viewMode === 'enhanced' && hasTableData && (
            <Button 
              variant="outline" 
              size="sm" 
              onClick={exportAsCSV}
              className="text-shakespeare-600 border-shakespeare-200 hover:bg-shakespeare-50"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
          )}
        </div>
      )}
      
      <div className="prose prose-sm max-w-none text-sm">
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            table: MarkdownTable,
            thead: MarkdownTableHeader,
            tbody: MarkdownTableBody,
            tr: MarkdownTableRow,
            td: MarkdownTableCell,
            th: MarkdownTableHead,
          }}
        >
          {currentContent}
        </ReactMarkdown>
      </div>
      
      {viewMode === 'enhanced' && hasTableData && (
        <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded border">
          <strong>Enhanced View:</strong> Structured data has been automatically converted to tables for better readability. 
          Toggle to "Original" to see the source text.
        </div>
      )}
    </div>
  );
}
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, Bookmark, BookmarkCheck, FileText, Code } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MACDocument {
  id: string;
  title: string;
  regulation_id: string;
  department: string;
  division?: string;
  filed: string | Date;
  effective: string | Date;
  status: 'Active' | 'Under Review';
  description?: string;
  // New fields for matching original MAC website
  rule_start?: string;
  rule_end?: string;
  admin_code_file?: string;
  pdf_url?: string;
  html_url?: string;
  last_updated?: string;
}

interface MACDocumentTableProps {
  documents: MACDocument[];
  savedRegulations: Set<string> | string[];
  onSave: (id: string) => void;
  entriesPerPage?: number;
  onEntriesChange?: (entries: number) => void;
}

type SortField = 'title' | 'start' | 'end' | 'admin_code_file' | 'last_updated';
type SortDirection = 'asc' | 'desc';

export function MACDocumentTable({ 
  documents, 
  savedRegulations,
  onSave,
  entriesPerPage = 10,
  onEntriesChange 
}: MACDocumentTableProps) {
  const navigate = useNavigate();
  const [sortField, setSortField] = useState<SortField>('title');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Format date with time like original MAC website
  const formatDateTime = (date: string | Date | undefined) => {
    if (!date || date === 'N/A' || (typeof date === 'string' && date.trim() === '')) return 'N/A';
    try {
      const d = typeof date === 'string' ? new Date(date) : date;
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return 'N/A';
    }
  };

  // Get rule start for display
  const getRuleStart = (doc: MACDocument) => {
    return doc.rule_start || doc.regulation_id || 'N/A';
  };

  // Get rule end for display
  const getRuleEnd = (doc: MACDocument) => {
    return doc.rule_end || 'N/A';
  };

  // Get admin code file name
  const getAdminCodeFile = (doc: MACDocument) => {
    if (doc.admin_code_file) return doc.admin_code_file;
    // Construct from start/end if available
    const start = doc.rule_start || doc.regulation_id;
    const end = doc.rule_end;
    if (start && end) {
      return `R ${start} to R ${end}`;
    } else if (start) {
      return `R ${start}`;
    }
    return 'N/A';
  };

  // Sort documents
  const sortedDocuments = [...documents].sort((a, b) => {
    let comparison = 0;
    
    switch (sortField) {
      case 'title':
        comparison = (a.title || '').localeCompare(b.title || '');
        break;
      case 'start': {
        const aStart = getRuleStart(a);
        const bStart = getRuleStart(b);
        comparison = aStart.localeCompare(bStart);
        break;
      }
      case 'end': {
        const aEnd = getRuleEnd(a);
        const bEnd = getRuleEnd(b);
        comparison = aEnd.localeCompare(bEnd);
        break;
      }
      case 'admin_code_file':
        comparison = getAdminCodeFile(a).localeCompare(getAdminCodeFile(b));
        break;
      case 'last_updated':
        comparison = (a.last_updated || a.filed || '').toString().localeCompare((b.last_updated || b.filed || '').toString());
        break;
    }
    
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const totalEntries = sortedDocuments.length;
  const displayCount = Math.min(entriesPerPage, totalEntries);

  return (
    <div className="space-y-4">
      {/* Table Controls */}
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Show</span>
        <Select 
          value={entriesPerPage.toString()} 
          onValueChange={(val) => onEntriesChange?.(parseInt(val))}
        >
          <SelectTrigger className="w-20">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="25">25</SelectItem>
            <SelectItem value="50">50</SelectItem>
            <SelectItem value="100">100</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-sm text-muted-foreground">entries</span>
      </div>

      {/* Table */}
      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12"></TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('title')}
                >
                  <div className="flex items-center gap-1">
                    Title
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold w-24"
                  onClick={() => handleSort('start')}
                >
                  <div className="flex items-center gap-1">
                    Start
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold w-24"
                  onClick={() => handleSort('end')}
                >
                  <div className="flex items-center gap-1">
                    End
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('admin_code_file')}
                >
                  <div className="flex items-center gap-1">
                    Admin Code File
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('last_updated')}
                >
                  <div className="flex items-center gap-1">
                    Last Updated On
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedDocuments.slice(0, entriesPerPage).map((doc) => {
                const isSaved = Array.isArray(savedRegulations) 
                  ? savedRegulations.includes(doc.id)
                  : savedRegulations.has(doc.id);
                return (
                  <TableRow 
                    key={doc.id}
                    className="cursor-pointer hover:bg-muted/30"
                    onClick={(e) => {
                      // Don't navigate if clicking buttons or links
                      if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('a')) return;
                      navigate(`/regulation/${doc.id}`);
                    }}
                  >
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSave(doc.id);
                        }}
                        className="h-8 w-8 p-0"
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-4 w-4 text-primary" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </Button>
                    </TableCell>
                    <TableCell className="max-w-md">
                      <div className="truncate font-medium" title={doc.title}>
                        {doc.title}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {getRuleStart(doc)}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {getRuleEnd(doc)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-sm">{getAdminCodeFile(doc)}</span>
                        <div className="flex items-center gap-1">
                          {doc.pdf_url && (
                            <a
                              href={doc.pdf_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center justify-center h-7 w-7 rounded hover:bg-muted"
                              title="View PDF"
                            >
                              <FileText className="h-4 w-4 text-red-600" />
                            </a>
                          )}
                          {doc.html_url && (
                            <a
                              href={doc.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center justify-center h-7 w-7 rounded hover:bg-muted"
                              title="View HTML"
                            >
                              <Code className="h-4 w-4 text-blue-600" />
                            </a>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      {formatDateTime(doc.last_updated || doc.filed)}
                    </TableCell>
                  </TableRow>
                );
              })}
              {sortedDocuments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No documents found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Table Info */}
      <div className="text-sm text-muted-foreground">
        Showing 1 to {displayCount} of {totalEntries} entries
      </div>
    </div>
  );
}

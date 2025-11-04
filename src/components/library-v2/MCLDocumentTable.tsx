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
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowUpDown, Bookmark, BookmarkCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface MCLDocument {
  id: string;
  title: string;
  regulation_id: string;
  act_document?: string;
  section_number?: string;
  description?: string;
  division?: string;
  chapter?: string;
  source?: 'Law';
}

interface MCLDocumentTableProps {
  documents: MCLDocument[];
  savedRegulations: Set<string> | string[];
  onSave: (id: string) => void;
  entriesPerPage?: number;
  onEntriesChange?: (entries: number) => void;
}

type SortField = 'document' | 'type' | 'description';
type SortDirection = 'asc' | 'desc';

export function MCLDocumentTable({ 
  documents, 
  savedRegulations,
  onSave,
  entriesPerPage = 25,
  onEntriesChange 
}: MCLDocumentTableProps) {
  const navigate = useNavigate();
  const [tableSearch, setTableSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('document');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Extract act document name for display (matching official website)
  const getDocumentNumber = (doc: MCLDocument) => {
    return doc.act_document || doc.section_number || doc.regulation_id || 'N/A';
  };

  // Determine document type
  const getDocumentType = (doc: MCLDocument) => {
    return 'Section';
  };

  // Get description
  const getDescription = (doc: MCLDocument) => {
    // Remove search score from title for description
    const cleanTitle = doc.title?.replace(/\s*\(\d+\.\d+\)$/, '') || '';
    return cleanTitle || doc.description || 'No description available';
  };

  // Filter and sort documents
  const filteredAndSorted = documents
    .filter(doc => {
      if (!tableSearch) return true;
      const searchLower = tableSearch.toLowerCase();
      return (
        getDocumentNumber(doc).toLowerCase().includes(searchLower) ||
        getDescription(doc).toLowerCase().includes(searchLower) ||
        doc.division?.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      
      switch (sortField) {
        case 'document': {
          const aNum = getDocumentNumber(a);
          const bNum = getDocumentNumber(b);
          
          // Parse section numbers like "388.1701" for proper numeric sorting
          const aParts = aNum.split('.').map(Number);
          const bParts = bNum.split('.').map(Number);
          
          for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
            const aPart = aParts[i] || 0;
            const bPart = bParts[i] || 0;
            if (aPart !== bPart) {
              comparison = aPart - bPart;
              break;
            }
          }
          break;
        }
        case 'type':
          comparison = getDocumentType(a).localeCompare(getDocumentType(b));
          break;
        case 'description':
          comparison = getDescription(a).localeCompare(getDescription(b));
          break;
      }
      
      return sortDirection === 'asc' ? comparison : -comparison;
    });

  const totalEntries = filteredAndSorted.length;
  const displayCount = Math.min(entriesPerPage, totalEntries);

  return (
    <div className="space-y-4">
      {/* Table Controls */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center">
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

        <div className="w-full sm:w-64">
          <Input
            placeholder="Search table..."
            value={tableSearch}
            onChange={(e) => setTableSearch(e.target.value)}
            className="w-full"
          />
        </div>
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
                  onClick={() => handleSort('document')}
                >
                  <div className="flex items-center gap-1">
                    Document
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('type')}
                >
                  <div className="flex items-center gap-1">
                    Type
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('description')}
                >
                  <div className="flex items-center gap-1">
                    Description
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSorted.slice(0, entriesPerPage).map((doc) => {
                const isSaved = Array.isArray(savedRegulations) 
                  ? savedRegulations.includes(doc.id)
                  : savedRegulations.has(doc.id);
                return (
                  <TableRow 
                    key={doc.id}
                    className="cursor-pointer hover:bg-muted/30"
                    onClick={(e) => {
                      // Don't navigate if clicking the bookmark button
                      if ((e.target as HTMLElement).closest('button')) return;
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
                    <TableCell className="font-medium">
                      {getDocumentNumber(doc)}
                    </TableCell>
                    <TableCell>{getDocumentType(doc)}</TableCell>
                    <TableCell className="max-w-xl">
                      <div className="truncate" title={getDescription(doc)}>
                        {getDescription(doc)}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
              {filteredAndSorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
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
        {tableSearch && ` (filtered from ${documents.length} total entries)`}
      </div>
    </div>
  );
}

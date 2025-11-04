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
}

interface MACDocumentTableProps {
  documents: MACDocument[];
  savedRegulations: Set<string> | string[];
  onSave: (id: string) => void;
  entriesPerPage?: number;
  onEntriesChange?: (entries: number) => void;
}

type SortField = 'section' | 'department' | 'title' | 'filed' | 'effective';
type SortDirection = 'asc' | 'desc';

export function MACDocumentTable({ 
  documents, 
  savedRegulations,
  onSave,
  entriesPerPage = 10,
  onEntriesChange 
}: MACDocumentTableProps) {
  const navigate = useNavigate();
  const [tableSearch, setTableSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('section');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Extract section number for sorting
  const getSectionNumber = (doc: MACDocument) => {
    return doc.regulation_id || 'N/A';
  };

  const formatDate = (date: string | Date | undefined) => {
    if (!date || date === 'N/A' || (typeof date === 'string' && date.trim() === '')) return 'N/A';
    try {
      const d = typeof date === 'string' ? new Date(date) : date;
      if (isNaN(d.getTime())) return 'N/A';
      return d.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: '2-digit', 
        day: '2-digit' 
      });
    } catch {
      return 'N/A';
    }
  };

  // Extract department-bureau for display
  const getDepartmentBureau = (doc: MACDocument) => {
    return `${doc.department}${doc.division && doc.division !== doc.department ? ` - ${doc.division}` : ''}`;
  };

  // Filter and sort documents
  const filteredAndSorted = documents
    .filter(doc => {
      if (!tableSearch) return true;
      const searchLower = tableSearch.toLowerCase();
      return (
        doc.title?.toLowerCase().includes(searchLower) ||
        doc.department?.toLowerCase().includes(searchLower) ||
        doc.division?.toLowerCase().includes(searchLower) ||
        getSectionNumber(doc).includes(searchLower)
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      
      switch (sortField) {
        case 'section': {
          const aNum = getSectionNumber(a);
          const bNum = getSectionNumber(b);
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
        case 'department':
          comparison = getDepartmentBureau(a).localeCompare(getDepartmentBureau(b));
          break;
        case 'title':
          comparison = (a.title || '').localeCompare(b.title || '');
          break;
        case 'filed':
          comparison = (a.filed || '').toString().localeCompare((b.filed || '').toString());
          break;
        case 'effective':
          comparison = (a.effective || '').toString().localeCompare((b.effective || '').toString());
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
                  onClick={() => handleSort('section')}
                >
                  <div className="flex items-center gap-1">
                    Rule Set #
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('department')}
                >
                  <div className="flex items-center gap-1">
                    Department - Bureau
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('title')}
                >
                  <div className="flex items-center gap-1">
                    Rule Set Title
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('filed')}
                >
                  <div className="flex items-center gap-1">
                    Filing Date
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('effective')}
                >
                  <div className="flex items-center gap-1">
                    Effective Date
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
                      {getSectionNumber(doc) || 'N/A'}
                    </TableCell>
                    <TableCell>{getDepartmentBureau(doc)}</TableCell>
                    <TableCell className="max-w-md">
                      <div className="truncate" title={doc.title}>
                        {doc.title}
                      </div>
                    </TableCell>
                    <TableCell>{formatDate(doc.filed)}</TableCell>
                    <TableCell>{formatDate(doc.effective)}</TableCell>
                  </TableRow>
                );
              })}
              {filteredAndSorted.length === 0 && (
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
        {tableSearch && ` (filtered from ${documents.length} total entries)`}
      </div>
    </div>
  );
}

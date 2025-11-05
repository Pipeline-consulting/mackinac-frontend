import { useState } from 'react';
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
import { Button } from '@/components/ui/button';
import { ArrowUpDown, ArrowLeft } from 'lucide-react';

interface MCLChapter {
  id: string;
  name: string;
  description: string;
  statutes: Record<string, any[]>;
}

interface MCLStatuteTableProps {
  chapter: MCLChapter | undefined;
  onStatuteClick: (statute: string) => void;
  onBack: () => void;
}

type SortField = 'statute' | 'sections';
type SortDirection = 'asc' | 'desc';

export function MCLStatuteTable({ chapter, onStatuteClick, onBack }: MCLStatuteTableProps) {
  const [tableSearch, setTableSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('statute');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  if (!chapter) {
    return (
      <div className="text-center py-8 text-muted-foreground">
        Chapter not found
      </div>
    );
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Build statute list
  const statutes = Object.entries(chapter.statutes).map(([statute, documents]) => ({
    name: statute,
    sectionCount: documents.length
  }));

  // Filter and sort
  const filteredAndSorted = statutes
    .filter(statute => {
      if (!tableSearch) return true;
      const searchLower = tableSearch.toLowerCase();
      return statute.name.toLowerCase().includes(searchLower);
    })
    .sort((a, b) => {
      let comparison = 0;
      
      switch (sortField) {
        case 'statute':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'sections':
          comparison = a.sectionCount - b.sectionCount;
          break;
      }
      
      return sortDirection === 'asc' ? comparison : -comparison;
    });

  return (
    <div className="space-y-4">
      {/* Back Button */}
      <Button 
        variant="ghost" 
        onClick={onBack}
        className="mb-2"
      >
        <ArrowLeft className="mr-2 h-4 w-4" />
        Back to Chapters
      </Button>

      {/* Chapter Header */}
      <div className="mb-4">
        <h2 className="text-2xl font-semibold">{chapter.name}</h2>
        <p className="text-muted-foreground">{chapter.description}</p>
      </div>

      {/* Search */}
      <div className="flex justify-end">
        <div className="w-full sm:w-64">
          <Input
            placeholder="Search statutes..."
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
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold"
                  onClick={() => handleSort('statute')}
                >
                  <div className="flex items-center gap-1">
                    Statute
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
                <TableHead 
                  className="cursor-pointer hover:bg-muted/50 font-semibold w-48"
                  onClick={() => handleSort('sections')}
                >
                  <div className="flex items-center gap-1">
                    Sections Count
                    <ArrowUpDown className="h-3 w-3" />
                  </div>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAndSorted.map((statute) => (
                <TableRow 
                  key={statute.name}
                  className="cursor-pointer hover:bg-muted/30"
                  onClick={() => onStatuteClick(statute.name)}
                >
                  <TableCell className="font-medium">{statute.name}</TableCell>
                  <TableCell>
                    {statute.sectionCount.toLocaleString()} sections
                  </TableCell>
                </TableRow>
              ))}
              {filteredAndSorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                    No statutes found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Table Info */}
      <div className="text-sm text-muted-foreground">
        Showing {filteredAndSorted.length} of {statutes.length} statutes
        {tableSearch && ` (filtered)`}
      </div>
    </div>
  );
}

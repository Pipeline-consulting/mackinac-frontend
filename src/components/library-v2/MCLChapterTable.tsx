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
import { ArrowUpDown } from 'lucide-react';
import { MCL_CHAPTER_DESCRIPTIONS } from '@/data/mclChapterDescriptions';

interface MCLChapter {
  id: string;
  name: string;
  description: string;
  statutes: Record<string, any[]>;
}

interface MCLChapterTableProps {
  chapters: MCLChapter[];
  onChapterClick: (chapterId: string) => void;
  isLoading?: boolean;
}

type SortField = 'chapter' | 'description';
type SortDirection = 'asc' | 'desc';

export function MCLChapterTable({ chapters, onChapterClick, isLoading = false }: MCLChapterTableProps) {
  const [tableSearch, setTableSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('chapter');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  // Build complete chapter list from MCL_CHAPTER_DESCRIPTIONS
  const allChapters = Object.keys(MCL_CHAPTER_DESCRIPTIONS).map(chapterNum => {
    const hierarchyChapter = chapters.find(c => c.id === chapterNum);
    const documentCount = hierarchyChapter 
      ? Object.values(hierarchyChapter.statutes).flat().length 
      : 0;
    
    return {
      id: chapterNum,
      name: `Chapter ${chapterNum}`,
      description: MCL_CHAPTER_DESCRIPTIONS[chapterNum],
      documentCount,
      isEmpty: documentCount === 0
    };
  });

  // Filter and sort
  const filteredAndSorted = allChapters
    .filter(chapter => {
      if (!tableSearch) return true;
      const searchLower = tableSearch.toLowerCase();
      return (
        chapter.name.toLowerCase().includes(searchLower) ||
        chapter.description.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => {
      let comparison = 0;
      
      switch (sortField) {
        case 'chapter':
          comparison = parseInt(a.id) - parseInt(b.id);
          break;
        case 'description':
          comparison = a.description.localeCompare(b.description);
          break;
      }
      
      return sortDirection === 'asc' ? comparison : -comparison;
    });

  return (
    <div className="space-y-4">
      {/* Search */}
      <div className="flex justify-end">
        <div className="w-full sm:w-64">
          <Input
            placeholder="Search chapters..."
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
                  className="cursor-pointer hover:bg-muted/50 font-semibold w-48"
                  onClick={() => handleSort('chapter')}
                >
                  <div className="flex items-center gap-1">
                    Document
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
              {filteredAndSorted.map((chapter) => (
                <TableRow 
                  key={chapter.id}
                  className={`cursor-pointer hover:bg-muted/30 ${chapter.isEmpty ? 'opacity-50' : ''}`}
                  onClick={() => !chapter.isEmpty && onChapterClick(chapter.id)}
                >
                  <TableCell className="font-medium">
                    <div className="flex items-center gap-2">
                      {chapter.name}
                      {chapter.documentCount > 0 && (
                        <span className="text-xs text-muted-foreground">
                          ({chapter.documentCount.toLocaleString()} sections)
                        </span>
                      )}
                      {chapter.isEmpty && (
                        <span className="text-xs text-muted-foreground">(0 sections)</span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>{chapter.description}</TableCell>
                </TableRow>
              ))}
              {filteredAndSorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                    No chapters found
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Table Info */}
      <div className="text-sm text-muted-foreground flex items-center gap-2">
        <span>
          Showing {filteredAndSorted.length} of {allChapters.length} chapters
          {tableSearch && ` (filtered)`}
        </span>
        {isLoading && (
          <span className="text-xs text-primary animate-pulse">
            • Loading sections...
          </span>
        )}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StandardTable, type ColumnDef, type SortConfig } from '@/components/standard-table';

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

const getDocumentNumber = (doc: MCLDocument) => doc.act_document || doc.section_number || doc.regulation_id || 'N/A';

const getDescription = (doc: MCLDocument) => {
  const cleanTitle = doc.title?.replace(/\s*\(\d+\.\d+\)$/, '') || '';
  return cleanTitle || doc.description || 'No description available';
};

export function MCLDocumentTable({
  documents,
  savedRegulations,
  onSave,
  entriesPerPage = 25,
  onEntriesChange
}: MCLDocumentTableProps) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<SortConfig>({ field: 'document', direction: 'asc' });

  const isSaved = (id: string) =>
    Array.isArray(savedRegulations) ? savedRegulations.includes(id) : savedRegulations.has(id);

  const columns: ColumnDef<MCLDocument>[] = [
    {
      id: 'bookmark',
      header: '',
      className: 'w-12',
      cell: (doc) => (
        <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); onSave(doc.id); }} className="h-8 w-8 p-0">
          {isSaved(doc.id) ? <BookmarkCheck className="h-4 w-4 text-primary" /> : <Bookmark className="h-4 w-4" />}
        </Button>
      ),
    },
    { id: 'document', header: 'Document', sortable: true, cell: (doc) => <span className="font-medium">{getDocumentNumber(doc)}</span> },
    { id: 'type', header: 'Type', sortable: true, hideOnMobile: true, cell: () => 'Section' },
    {
      id: 'description', header: 'Description', sortable: true, className: 'max-w-xl',
      cell: (doc) => <div className="truncate" title={getDescription(doc)}>{getDescription(doc)}</div>,
    },
  ];

  const sorted = [...documents].sort((a, b) => {
    let cmp = 0;
    switch (sort.field) {
      case 'document': {
        const aParts = getDocumentNumber(a).split('.').map(Number);
        const bParts = getDocumentNumber(b).split('.').map(Number);
        for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
          if ((aParts[i] || 0) !== (bParts[i] || 0)) { cmp = (aParts[i] || 0) - (bParts[i] || 0); break; }
        }
        break;
      }
      case 'type': cmp = 0; break;
      case 'description': cmp = getDescription(a).localeCompare(getDescription(b)); break;
    }
    return sort.direction === 'asc' ? cmp : -cmp;
  });

  const paginated = sorted.slice(0, entriesPerPage);
  const totalEntries = sorted.length;

  return (
    <StandardTable
      data={paginated}
      columns={columns}
      keyField="id"
      sort={sort}
      onSortChange={(field, direction) => setSort({ field, direction })}
      onRowClick={(doc) => navigate(`/regulation/${doc.id}`)}
      pagination={{
        currentPage: 1,
        totalPages: Math.ceil(totalEntries / entriesPerPage),
        totalCount: totalEntries,
        itemsPerPage: entriesPerPage,
        onPageChange: () => {},
        onItemsPerPageChange: onEntriesChange,
      }}
      emptyMessage="No documents found"
      showViewToggle={false}
    />
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkCheck, FileText, Code } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { StandardTable, type ColumnDef, type SortConfig } from '@/components/standard-table';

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

const formatDateTime = (date: string | Date | undefined) => {
  if (!date || date === 'N/A' || (typeof date === 'string' && date.trim() === '')) return 'N/A';
  try {
    const d = typeof date === 'string' ? new Date(date) : date;
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString('en-US', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: true
    });
  } catch {
    return 'N/A';
  }
};

const getRuleStart = (doc: MACDocument) => doc.rule_start || doc.regulation_id || 'N/A';
const getRuleEnd = (doc: MACDocument) => doc.rule_end || 'N/A';

const getAdminCodeFile = (doc: MACDocument) => {
  if (doc.admin_code_file) return doc.admin_code_file;
  const start = doc.rule_start || doc.regulation_id;
  const end = doc.rule_end;
  if (start && end) return `R ${start} to R ${end}`;
  if (start) return `R ${start}`;
  return 'N/A';
};

export function MACDocumentTable({
  documents,
  savedRegulations,
  onSave,
  entriesPerPage = 10,
  onEntriesChange
}: MACDocumentTableProps) {
  const navigate = useNavigate();
  const [sort, setSort] = useState<SortConfig>({ field: 'title', direction: 'asc' });

  const isSaved = (id: string) =>
    Array.isArray(savedRegulations) ? savedRegulations.includes(id) : savedRegulations.has(id);

  const columns: ColumnDef<MACDocument>[] = [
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
    { id: 'title', header: 'Title', sortable: true, className: 'max-w-md', cell: (doc) => <div className="truncate font-medium" title={doc.title}>{doc.title}</div> },
    { id: 'start', header: 'Start', sortable: true, className: 'w-24', cell: (doc) => <span className="font-mono text-sm">{getRuleStart(doc)}</span> },
    { id: 'end', header: 'End', sortable: true, className: 'w-24', hideOnMobile: true, cell: (doc) => <span className="font-mono text-sm">{getRuleEnd(doc)}</span> },
    {
      id: 'admin_code_file', header: 'Admin Code File', sortable: true, hideOnMobile: true,
      cell: (doc) => (
        <div className="flex items-center gap-2">
          <span className="text-sm">{getAdminCodeFile(doc)}</span>
          <div className="flex items-center gap-1">
            {doc.pdf_url && (
              <a href={doc.pdf_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center justify-center h-7 w-7 rounded hover:bg-muted" title="View PDF">
                <FileText className="h-4 w-4 text-red-600" />
              </a>
            )}
            {doc.html_url && (
              <a href={doc.html_url} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center justify-center h-7 w-7 rounded hover:bg-muted" title="View HTML">
                <Code className="h-4 w-4 text-blue-600" />
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'last_updated', header: 'Last Updated On', sortable: true, hideOnMobile: true,
      cell: (doc) => <span className="text-sm">{formatDateTime(doc.last_updated || doc.filed)}</span>,
    },
  ];

  const sorted = [...documents].sort((a, b) => {
    let cmp = 0;
    switch (sort.field) {
      case 'title': cmp = (a.title || '').localeCompare(b.title || ''); break;
      case 'start': cmp = getRuleStart(a).localeCompare(getRuleStart(b)); break;
      case 'end': cmp = getRuleEnd(a).localeCompare(getRuleEnd(b)); break;
      case 'admin_code_file': cmp = getAdminCodeFile(a).localeCompare(getAdminCodeFile(b)); break;
      case 'last_updated': cmp = (a.last_updated || a.filed || '').toString().localeCompare((b.last_updated || b.filed || '').toString()); break;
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

import { StandardTable, type ColumnDef, type PaginationConfig } from '@/components/standard-table';
import { highlightSearchTerm } from "@/utils/textHighlighter";
import { cn } from "@/lib/utils";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentOf } from "@/utils/nonCurrent";

interface Regulation {
  id: string;
  title: string;
  description: string;
  regulationId: string;
  department: string;
  division: string;
  status: "Active" | "Under Review";
  sourceName: string;
}

interface FeedDocumentTableProps {
  documents: Regulation[];
  searchQuery: string;
  savedRegulations: string[];
  onSave: (id: string) => void;
  onDocumentClick?: (doc: Regulation) => void;
  activeDocId?: string | null;
  pagination?: PaginationConfig;
  loading?: boolean;
}

export function FeedDocumentTable({
  documents,
  searchQuery,
  onDocumentClick,
  activeDocId,
  pagination,
  loading,
}: FeedDocumentTableProps) {
  // "Under Review" is how a repealed record's status reaches this table.
  const markerFor = (row: Regulation) =>
    nonCurrentOf({ source: row.sourceName, title: row.title, isRepealed: row.status === "Under Review" });

  const columns: ColumnDef<Regulation>[] = [
    {
      id: 'rule',
      header: 'Rule',
      className: 'w-[110px] font-mono text-xs text-muted-foreground',
      cell: (row) => (
        <span className="whitespace-nowrap">
          {highlightSearchTerm(row.regulationId, searchQuery)}
        </span>
      ),
    },
    {
      id: 'title',
      header: 'Title',
      className: 'min-w-[280px]',
      cell: (row) => (
        <div className="min-w-0">
          <span className={cn("font-medium text-foreground", activeDocId === row.id && "text-primary")}>
            {highlightSearchTerm(row.title || row.regulationId, searchQuery)}
          </span>
          {row.description && <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{highlightSearchTerm(row.description, searchQuery)}</div>}
          <NonCurrentBadge marker={markerFor(row)} className="mt-1" />
        </div>
      ),
    },
    {
      id: 'bureau',
      header: 'Bureau',
      className: 'w-[180px]',
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-muted-foreground">{highlightSearchTerm(row.division || row.department || "—", searchQuery)}</span>
      ),
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-[110px]',
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-muted-foreground">{row.sourceName === "Michigan Compiled Laws" ? "Statute" : "Rule"}</span>
      ),
    },
  ];

  return (
    <StandardTable
      data={documents}
      columns={columns}
      keyField="id"
      onRowClick={onDocumentClick}
      rowClassName={(row) =>
        activeDocId === row.id ? "bg-accent/60 hover:bg-accent" : ""
      }
      pagination={pagination}
      loading={loading}
      flat
      defaultView="table"
      emptyMessage={
        searchQuery
          ? `No regulations found for "${searchQuery}"`
          : "No regulations found matching your criteria."
      }
      showViewToggle={false}
    />
  );
}

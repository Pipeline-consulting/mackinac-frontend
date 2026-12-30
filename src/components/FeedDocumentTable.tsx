import { StandardTable, type ColumnDef, type PaginationConfig } from '@/components/standard-table';
import { highlightSearchTerm } from "@/utils/textHighlighter";
import { cn } from "@/lib/utils";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentOf } from "@/utils/nonCurrent";
import { useNewUI } from "@/hooks/useNewUI";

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

  const { enabled: newUI } = useNewUI();

  const currentColumns: ColumnDef<Regulation>[] = [
    {
      id: 'document',
      header: 'Document',
      className: 'w-[45%]',
      cell: (row) => (
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn(
            "text-primary hover:underline font-medium truncate",
            activeDocId === row.id && "text-shakespeare-700"
          )}>
            {highlightSearchTerm(row.title || row.regulationId, searchQuery)}
          </span>
          <NonCurrentBadge marker={markerFor(row)} />
        </span>
      ),
    },
    {
      id: 'type',
      header: 'Type',
      className: 'w-[20%]',
      hideOnMobile: true,
      cell: (row) => (
        <span className="text-muted-foreground">
          {row.sourceName === "Michigan Compiled Laws" ? "Statute" : "Rule"}
        </span>
      ),
    },
    {
      id: 'description',
      header: 'Description',
      className: 'w-[35%]',
      hideOnMobile: true,
      cell: (row) => (
        <div className={cn("truncate", markerFor(row) && "text-muted-foreground")}>
          {highlightSearchTerm(row.division || row.description, searchQuery)}
        </div>
      ),
    },
  ];

  // The redesign's columns (PIP-1561).
  const newColumns: ColumnDef<Regulation>[] = [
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
      columns={newUI ? newColumns : currentColumns}
      keyField="id"
      onRowClick={onDocumentClick}
      rowClassName={(row) =>
        activeDocId !== row.id
          ? ""
          : newUI
            ? "bg-accent/60 hover:bg-accent"
            : "bg-shakespeare-50 hover:bg-shakespeare-100"
      }
      pagination={pagination}
      loading={loading}
      flat={newUI}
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

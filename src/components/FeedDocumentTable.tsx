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

  return (
    <StandardTable
      data={documents}
      columns={columns}
      keyField="id"
      onRowClick={onDocumentClick}
      rowClassName={(row) =>
        activeDocId === row.id ? "bg-shakespeare-50 hover:bg-shakespeare-100" : ""
      }
      pagination={pagination}
      loading={loading}
      emptyMessage={
        searchQuery
          ? `No regulations found for "${searchQuery}"`
          : "No regulations found matching your criteria."
      }
      showViewToggle={false}
    />
  );
}

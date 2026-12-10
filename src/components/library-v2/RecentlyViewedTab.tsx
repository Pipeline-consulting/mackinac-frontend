import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, FileText, Scale, Trash2 } from "lucide-react";
import { useViewHistory, ViewHistoryItem } from "@/contexts/ViewHistoryContext";
import { formatRelativeTime } from "@/utils/dateUtils";
import { getSourceBadge } from "@/utils/sourceLabels";
import { StandardTable, type ColumnDef, type RowAction } from "@/components/standard-table";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentOf } from "@/utils/nonCurrent";

interface RecentlyViewedTabProps {
  onBrowseClick: (mode: 'mac' | 'mcl') => void;
}

const columns: ColumnDef<ViewHistoryItem>[] = [
  {
    id: "document",
    header: "Document",
    cell: (item) => {
      const badge = getSourceBadge(item.sourceName);
      return (
        <div className="flex items-center gap-3 min-w-0">
          <span className={cn(
            "text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0",
            badge.className
          )}>
            {badge.label}
          </span>
          <NonCurrentBadge
            marker={nonCurrentOf({
              source: item.sourceName,
              title: item.title,
              legislativeCycle: item.legislativeCycle,
              isRepealed: item.isRepealed,
            })}
          />
          <div className="min-w-0">
            <p className="text-sm font-medium truncate">{item.title}</p>
            {(item.department || item.chapter) && (
              <p className="text-xs text-muted-foreground truncate">
                {item.department || item.chapter}
                {item.bureau && ` › ${item.bureau}`}
              </p>
            )}
          </div>
        </div>
      );
    },
  },
  {
    id: "viewedAt",
    header: "Viewed",
    className: "w-36 text-right",
    hideOnMobile: true,
    cell: (item) => (
      <span className="text-xs text-muted-foreground whitespace-nowrap">
        {formatRelativeTime(item.viewedAt)}
      </span>
    ),
  },
];

export function RecentlyViewedTab({ onBrowseClick }: RecentlyViewedTabProps) {
  const navigate = useNavigate();
  const { history, clearHistory, removeFromHistory, mergeMetadata } = useViewHistory();

  // Correct any stale/wrong source labels already sitting in localStorage
  // (e.g. entries written before this fix, or from a document type the
  // backend previously mislabeled as "Unknown") by re-fetching real
  // metadata for everything currently in history.
  useEffect(() => {
    if (history.length === 0) return;
    const ids = history.map(item => item.id);
    let cancelled = false;

    api.getDocumentsMetadata(ids)
      .then(documents => {
        if (cancelled || documents.length === 0) return;
        mergeMetadata(documents.map(doc => ({
          id: doc.id,
          // A missing/"Unknown" source from this endpoint (e.g. a document
          // whose Mongo record lacks a source field) is less trustworthy
          // than a sourceName already recorded at view-time from raw_data —
          // leave it out so mergeMetadata's undefined-skip preserves the
          // existing value instead of overwriting a good badge with "Unknown".
          sourceName: doc.source && doc.source !== 'Unknown' ? doc.source : undefined,
          sourceId: doc.source_id,
          title: doc.title,
          department: doc.department,
          chapter: doc.chapter,
          section_number: doc.section_number,
        })));
      })
      .catch(error => {
        console.error('[RecentlyViewedTab] Failed to refresh document metadata:', error);
      });

    return () => {
      cancelled = true;
    };
    // Only re-run when the set of history IDs actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history.map(item => item.id).join(',')]);

  if (history.length === 0) {
    return (
      <Card className="p-8 text-center">
        <Clock className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
        <h3 className="text-lg font-semibold mb-2">No Recently Viewed Documents</h3>
        <p className="text-muted-foreground mb-6">
          Browse Admin Code or Compiled Laws to get started. Your recently viewed documents will appear here.
        </p>
        <div className="flex justify-center gap-3">
          <Button variant="outline" onClick={() => onBrowseClick('mac')} className="gap-2">
            <FileText className="h-4 w-4" />
            Browse Admin Code
          </Button>
          <Button variant="outline" onClick={() => onBrowseClick('mcl')} className="gap-2">
            <Scale className="h-4 w-4" />
            Browse Compiled Laws
          </Button>
        </div>
      </Card>
    );
  }

  const actions: RowAction<ViewHistoryItem>[] = [
    {
      label: "Remove",
      icon: Trash2,
      variant: "destructive",
      onClick: (item) => removeFromHistory(item.id),
    },
  ];

  const headerActions = (
    <button
      onClick={clearHistory}
      className="text-xs text-muted-foreground hover:text-destructive transition-colors flex items-center gap-1"
    >
      <Trash2 className="h-3 w-3" />
      Clear All
    </button>
  );

  return (
    <StandardTable
      data={history}
      columns={columns}
      keyField="id"
      onRowClick={(item) => navigate(`/regulation/${item.id}`)}
      actions={actions}
      headerActions={headerActions}
      showViewToggle={false}
      emptyMessage="No recently viewed documents"
      emptyIcon={Clock}
    />
  );
}

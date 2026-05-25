import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, FileText, Scale, Trash2 } from "lucide-react";
import { useViewHistory, ViewHistoryItem } from "@/contexts/ViewHistoryContext";
import { formatRelativeTime } from "@/utils/dateUtils";
import { StandardTable, type ColumnDef, type RowAction } from "@/components/standard-table";
import { cn } from "@/lib/utils";

interface RecentlyViewedTabProps {
  onBrowseClick: (mode: 'mac' | 'mcl') => void;
}

const columns: ColumnDef<ViewHistoryItem>[] = [
  {
    id: "document",
    header: "Document",
    cell: (item) => (
      <div className="flex items-center gap-3 min-w-0">
        <span className={cn(
          "text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0",
          item.source === 'mac'
            ? "bg-shakespeare-100 text-shakespeare-700"
            : "bg-amber-100 text-amber-700"
        )}>
          {item.source === 'mac' ? 'Admin Code' : 'Compiled Law'}
        </span>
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
    ),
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
  const { history, clearHistory, removeFromHistory } = useViewHistory();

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

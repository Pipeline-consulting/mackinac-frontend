import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Clock, FileText, Scale, Trash2, X } from "lucide-react";
import { useViewHistory, ViewHistoryItem } from "@/contexts/ViewHistoryContext";
import { formatRelativeTime } from "@/utils/dateUtils";
import { cn } from "@/lib/utils";

interface RecentlyViewedTabProps {
  onBrowseClick: (mode: 'mac' | 'mcl') => void;
}

export function RecentlyViewedTab({ onBrowseClick }: RecentlyViewedTabProps) {
  const navigate = useNavigate();
  const { history, clearHistory, removeFromHistory } = useViewHistory();

  const handleDocumentClick = (item: ViewHistoryItem) => {
    navigate(`/regulation/${item.id}`);
  };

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

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium text-muted-foreground">Recently Viewed</span>
          <span className="text-xs text-muted-foreground/60">{history.length} {history.length === 1 ? 'document' : 'documents'}</span>
        </div>
        <button
          onClick={clearHistory}
          className="text-xs text-muted-foreground hover:text-destructive transition-colors flex items-center gap-1"
        >
          <Trash2 className="h-3 w-3" />
          Clear All
        </button>
      </div>

      <div className="rounded-lg border border-border bg-white overflow-hidden">
        {history.map((item, index) => (
          <div
            key={item.id}
            className={cn(
              "flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-muted/40 transition-colors group",
              index < history.length - 1 && "border-b border-border"
            )}
            onClick={() => handleDocumentClick(item)}
          >
            <span className={cn(
              "text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0",
              item.source === 'mac'
                ? "bg-shakespeare-100 text-shakespeare-700"
                : "bg-amber-100 text-amber-700"
            )}>
              {item.source === 'mac' ? 'Admin Code' : 'Compiled Law'}
            </span>

            <div className="flex-1 min-w-0">
              <span className="text-sm font-medium truncate block">{item.title}</span>
              {(item.department || item.chapter) && (
                <span className="text-xs text-muted-foreground truncate block">
                  {item.department || item.chapter}
                  {item.bureau && ` › ${item.bureau}`}
                </span>
              )}
            </div>

            <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
              {formatRelativeTime(item.viewedAt)}
            </span>

            <button
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive shrink-0"
              onClick={(e) => {
                e.stopPropagation();
                removeFromHistory(item.id);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { 
  Clock, 
  FileText, 
  Scale, 
  Trash2
} from "lucide-react";
import { useViewHistory, ViewHistoryItem } from "@/contexts/ViewHistoryContext";
import { formatRelativeTime } from "@/utils/dateUtils";

interface RecentlyViewedTabProps {
  onBrowseClick: (mode: 'mac' | 'mcl') => void;
}

export function RecentlyViewedTab({ onBrowseClick }: RecentlyViewedTabProps) {
  const navigate = useNavigate();
  const { history, clearHistory, removeFromHistory } = useViewHistory();
  
  console.log('[RecentlyViewedTab] Current history:', history);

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
          <Button 
            variant="outline" 
            onClick={() => onBrowseClick('mac')}
            className="gap-2"
          >
            <FileText className="h-4 w-4" />
            Browse Admin Code
          </Button>
          <Button 
            variant="outline" 
            onClick={() => onBrowseClick('mcl')}
            className="gap-2"
          >
            <Scale className="h-4 w-4" />
            Browse Compiled Laws
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Clock className="h-5 w-5 text-muted-foreground" />
          Recently Viewed
          <Badge variant="secondary" className="ml-2">
            {history.length} {history.length === 1 ? 'document' : 'documents'}
          </Badge>
        </h2>
        <Button 
          variant="ghost" 
          size="sm" 
          onClick={clearHistory}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Clear All
        </Button>
      </div>

      <div className="space-y-2">
        {history.map((item) => (
          <Card 
            key={item.id}
            className="p-4 hover:bg-accent/50 transition-colors cursor-pointer group"
            onClick={() => handleDocumentClick(item)}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <div className={`p-2 rounded-md ${
                  item.source === 'mac' 
                    ? 'bg-shakespeare-100 text-shakespeare-700' 
                    : 'bg-amber-100 text-amber-700'
                }`}>
                  {item.source === 'mac' ? (
                    <FileText className="h-4 w-4" />
                  ) : (
                    <Scale className="h-4 w-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge 
                      variant="outline" 
                      className={`text-xs ${
                        item.source === 'mac' 
                          ? 'border-shakespeare-300 text-shakespeare-700' 
                          : 'border-amber-300 text-amber-700'
                      }`}
                    >
                      {item.source === 'mac' ? 'Admin Code' : 'Compiled Law'}
                    </Badge>
                    {item.section_number && (
                      <span className="text-xs text-muted-foreground">
                        {item.section_number}
                      </span>
                    )}
                  </div>
                  <h3 className="font-medium text-foreground truncate">
                    {item.title}
                  </h3>
                  {(item.department || item.chapter) && (
                    <p className="text-sm text-muted-foreground truncate">
                      {item.department || item.chapter}
                      {item.bureau && ` › ${item.bureau}`}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-muted-foreground whitespace-nowrap">
                  {formatRelativeTime(item.viewedAt)}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeFromHistory(item.id);
                  }}
                >
                  <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive" />
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

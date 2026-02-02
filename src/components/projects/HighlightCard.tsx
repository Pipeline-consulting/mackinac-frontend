import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { MoreHorizontal, Pencil, Trash2, MessageSquare, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { Highlight } from "@/contexts/HighlightsContext";

interface HighlightCardProps {
  highlight: Highlight;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const colorBorderClasses: Record<string, string> = {
  green: "border-l-green-500",
  blue: "border-l-blue-500",
  red: "border-l-red-500",
  purple: "border-l-purple-500",
  yellow: "border-l-yellow-500",
};

export function HighlightCard({ highlight, onClick, onEdit, onDelete }: HighlightCardProps) {
  const [deleteConfirmPending, setDeleteConfirmPending] = useState(false);

  const isConversationHighlight = highlight.sourceType === 'conversation' || 
    highlight.documentId?.startsWith('conversation:') ||
    !!highlight.conversationId;

  // Get a preview of the highlighted text
  const textPreview = highlight.text.length > 120 
    ? highlight.text.substring(0, 120) + "..." 
    : highlight.text;

  const handleDeleteClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleteConfirmPending) {
      // Second click - actually delete
      onDelete();
      setDeleteConfirmPending(false);
    } else {
      // First click - prime for deletion
      setDeleteConfirmPending(true);
    }
  };

  const handleDropdownClose = () => {
    // Reset the delete confirmation state when dropdown closes
    setDeleteConfirmPending(false);
  };

  return (
    <div
      className={cn(
        "group relative bg-card border border-border rounded-lg p-4 cursor-pointer",
        "hover:border-primary/50 hover:shadow-sm transition-all",
        "h-44 flex flex-col border-l-4",
        colorBorderClasses[highlight.color]
      )}
      onClick={onClick}
    >
      {/* Actions Menu */}
      <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
        <DropdownMenu onOpenChange={(open) => !open && handleDropdownClose()}>
          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
            <Button variant="ghost" size="icon" className="h-7 w-7">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onEdit(); }}>
              <Pencil className="h-4 w-4 mr-2" />
              Edit
            </DropdownMenuItem>
            <DropdownMenuItem 
              className={cn(
                "transition-colors duration-200",
                deleteConfirmPending 
                  ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" 
                  : "hover:bg-red-100 hover:text-red-700 dark:hover:bg-red-900/30 dark:hover:text-red-400"
              )}
              onClick={handleDeleteClick}
            >
              <Trash2 
                className={cn(
                  "h-4 w-4 mr-2 transition-transform duration-300",
                  deleteConfirmPending && "rotate-90"
                )} 
              />
              {deleteConfirmPending ? "Click to confirm" : "Delete"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Source Badge */}
      <div className="flex items-center gap-2 mb-2">
        {isConversationHighlight ? (
          <span className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full flex items-center gap-1">
            <MessageSquare className="h-3 w-3" />
            Chat
          </span>
        ) : (
          <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full flex items-center gap-1">
            <FileText className="h-3 w-3" />
            Document
          </span>
        )}
      </div>

      {/* Highlighted Text */}
      <p className="text-sm text-foreground flex-1 line-clamp-3 overflow-hidden italic">
        "{textPreview}"
      </p>

      {/* Note Preview */}
      {highlight.note && (
        <p className="text-xs text-muted-foreground line-clamp-1 mt-1">
          {highlight.note}
        </p>
      )}

      {/* Tags & Timestamp */}
      <div className="mt-auto pt-2 flex items-center justify-between">
        <div className="flex items-center gap-1 flex-wrap overflow-hidden">
          {highlight.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="text-xs bg-muted px-1.5 py-0.5 rounded truncate max-w-20"
            >
              {tag}
            </span>
          ))}
          {highlight.tags.length > 2 && (
            <span className="text-xs text-muted-foreground">+{highlight.tags.length - 2}</span>
          )}
        </div>
        <span className="text-xs text-muted-foreground shrink-0">
          {formatDistanceToNow(new Date(highlight.createdAt), { addSuffix: true })}
        </span>
      </div>
    </div>
  );
}

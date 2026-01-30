import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Highlighter, MoreHorizontal, Pencil, Trash2, MessageSquare, FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Highlight } from "@/contexts/HighlightsContext";

interface HighlightCardProps {
  highlight: Highlight;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

const colorClasses: Record<string, string> = {
  green: "bg-green-500",
  blue: "bg-blue-500",
  red: "bg-red-500",
  purple: "bg-purple-500",
  yellow: "bg-yellow-500",
};

const colorBorderClasses: Record<string, string> = {
  green: "border-l-green-500",
  blue: "border-l-blue-500",
  red: "border-l-red-500",
  purple: "border-l-purple-500",
  yellow: "border-l-yellow-500",
};

export function HighlightCard({ highlight, onClick, onEdit, onDelete }: HighlightCardProps) {
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const isConversationHighlight = highlight.sourceType === 'conversation' || 
    highlight.documentId?.startsWith('conversation:') ||
    !!highlight.conversationId;

  // Get a preview of the highlighted text
  const textPreview = highlight.text.length > 120 
    ? highlight.text.substring(0, 120) + "..." 
    : highlight.text;

  const handleDelete = () => {
    onDelete();
    setIsDeleteOpen(false);
  };

  return (
    <>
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
          <DropdownMenu>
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
                className="text-destructive"
                onClick={(e) => { e.stopPropagation(); setIsDeleteOpen(true); }}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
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

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Highlight</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this highlight? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

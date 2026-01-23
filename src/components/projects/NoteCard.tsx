import { formatDistanceToNow } from "date-fns";
import { StickyNote, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import type { ProjectNote } from "@/contexts/ProjectsContext";

interface NoteCardProps {
  note: ProjectNote;
  onClick: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function NoteCard({ note, onClick, onEdit, onDelete }: NoteCardProps) {
  // Get a preview of the content (first 100 characters)
  const contentPreview = note.content.length > 100 
    ? note.content.substring(0, 100) + "..." 
    : note.content;

  return (
    <div
      className={cn(
        "group relative bg-card border border-border rounded-lg p-4 cursor-pointer",
        "hover:border-primary/50 hover:shadow-sm transition-all",
        "h-40 flex flex-col"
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
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Content */}
      <div className="flex items-center gap-2 mb-2">
        <StickyNote className="h-4 w-4 text-primary shrink-0" />
        <h3 className="font-medium text-sm truncate pr-6">{note.title || "Untitled Note"}</h3>
      </div>
      
      <p className="text-xs text-muted-foreground flex-1 line-clamp-4 overflow-hidden">
        {contentPreview || "No content"}
      </p>

      <div className="mt-auto pt-2">
        <span className="text-xs text-muted-foreground">
          {formatDistanceToNow(new Date(note.updatedAt), { addSuffix: true })}
        </span>
      </div>
    </div>
  );
}

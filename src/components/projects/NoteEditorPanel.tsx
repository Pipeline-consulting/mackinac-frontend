import { useState, useEffect } from "react";
import { X, Save, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { ProjectNote } from "@/contexts/ProjectsContext";

interface NoteEditorPanelProps {
  note: ProjectNote | null;
  isNew: boolean;
  onSave: (title: string, content: string) => void;
  onClose: () => void;
}

export function NoteEditorPanel({ note, isNew, onSave, onClose }: NoteEditorPanelProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

  // Reset form when note changes
  useEffect(() => {
    if (note) {
      setTitle(note.title);
      setContent(note.content);
    } else {
      setTitle("");
      setContent("");
    }
    setHasChanges(false);
  }, [note]);

  const handleTitleChange = (value: string) => {
    setTitle(value);
    setHasChanges(true);
  };

  const handleContentChange = (value: string) => {
    setContent(value);
    setHasChanges(true);
  };

  const handleSave = () => {
    onSave(title, content);
    setHasChanges(false);
  };

  const handleClose = () => {
    if (hasChanges) {
      // Could add a confirmation dialog here if desired
      onClose();
    } else {
      onClose();
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-2">
          <StickyNote className="h-4 w-4 text-primary" />
          <span className="text-sm font-medium">
            {isNew ? "New Note" : "Edit Note"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="default"
            size="sm"
            onClick={handleSave}
            disabled={!title.trim() && !content.trim()}
            className="h-7"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            Save
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={handleClose}
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Editor Content */}
      <div className="flex-1 flex flex-col p-4 gap-4 overflow-auto">
        <div className="space-y-2">
          <label htmlFor="note-title" className="text-sm font-medium">
            Title
          </label>
          <Input
            id="note-title"
            placeholder="Enter note title..."
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="text-lg font-medium"
            autoFocus={isNew}
          />
        </div>

        <div className="flex-1 flex flex-col space-y-2 min-h-0">
          <label htmlFor="note-content" className="text-sm font-medium">
            Content
          </label>
          <Textarea
            id="note-content"
            placeholder="Write your note here..."
            value={content}
            onChange={(e) => handleContentChange(e.target.value)}
            className={cn(
              "flex-1 resize-none min-h-[200px]",
              "focus-visible:ring-primary"
            )}
          />
        </div>
      </div>

      {/* Footer with status */}
      {hasChanges && (
        <div className="px-4 py-2 border-t border-border bg-muted/30">
          <p className="text-xs text-muted-foreground">
            Unsaved changes
          </p>
        </div>
      )}
    </div>
  );
}

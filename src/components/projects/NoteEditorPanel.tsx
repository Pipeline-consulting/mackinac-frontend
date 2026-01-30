import { useState, useEffect } from "react";
import { X, Save, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TipTapEditor } from "./TipTapEditor";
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
    onClose();
  };

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Header */}
      <div className="flex items-center justify-between p-3 border-b border-border bg-white">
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

      {/* Title Input */}
      <div className="p-4 pb-0">
        <Input
          placeholder="Note title..."
          value={title}
          onChange={(e) => handleTitleChange(e.target.value)}
          className="text-lg font-medium border-0 pl-3 pr-0 focus-visible:ring-0 shadow-none"
          autoFocus={isNew}
        />
      </div>

      {/* TipTap Editor */}
      <div className="flex-1 min-h-0 border-t border-border mt-2">
        <TipTapEditor
          content={content}
          onChange={handleContentChange}
          placeholder="Write your note..."
        />
      </div>

      {/* Footer with status */}
      {hasChanges && (
        <div className="px-4 py-2 border-t border-border bg-white">
          <p className="text-xs text-muted-foreground">
            Unsaved changes
          </p>
        </div>
      )}
    </div>
  );
}

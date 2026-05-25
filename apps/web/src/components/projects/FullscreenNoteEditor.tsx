import { useState, useEffect } from "react";
import { X, Save, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TipTapEditor } from "./TipTapEditor";
import type { ProjectNote } from "@/contexts/ProjectsContext";

interface FullscreenNoteEditorProps {
  note: ProjectNote | null;
  isNew: boolean;
  onSave: (title: string, content: string) => void;
  onClose: () => void;
}

export function FullscreenNoteEditor({ note, isNew, onSave, onClose }: FullscreenNoteEditorProps) {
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

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl + S to save
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        if (title.trim() || content.trim()) {
          handleSave();
        }
      }
      // Escape to close (only if no unsaved changes)
      if (e.key === 'Escape' && !hasChanges) {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [title, content, hasChanges, onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-background flex flex-col">
      {/* Minimal header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="gap-2 text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
          Back
        </Button>
        
        <div className="flex items-center gap-3">
          {hasChanges && (
            <span className="text-xs text-muted-foreground">Unsaved changes</span>
          )}
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!title.trim() && !content.trim()}
          >
            <Save className="h-4 w-4 mr-2" />
            Save
          </Button>
        </div>
      </div>

      {/* Centered writing area */}
      <div className="flex-1 overflow-auto">
        <div className="max-w-3xl mx-auto px-6 py-12">
          {/* Title input - large and prominent */}
          <input
            type="text"
            placeholder={isNew ? "Untitled" : "Note title..."}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            className="w-full text-3xl font-semibold bg-transparent border-0 outline-none placeholder:text-muted-foreground/50 mb-8"
            autoFocus={isNew}
          />
          
          {/* Content editor */}
          <div className="prose prose-lg max-w-none">
            <TipTapEditor
              content={content}
              onChange={handleContentChange}
              placeholder="Start writing..."
            />
          </div>
        </div>
      </div>
    </div>
  );
}

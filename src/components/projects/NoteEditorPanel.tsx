import { useState, useEffect } from "react";
import { Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TipTapEditor } from "./TipTapEditor";
import type { ProjectNote } from "@/contexts/ProjectsContext";

interface NoteEditorPanelProps {
  note: ProjectNote | null;
  isNew: boolean;
  onSave: (title: string, content: string) => void;
  onClose: () => void;
}

export function NoteEditorPanel({ note, onSave }: NoteEditorPanelProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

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

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Editor with inline title */}
      <div className="flex-1 min-h-0">
        <TipTapEditor
          content={content}
          onChange={handleContentChange}
          placeholder="Write your note..."
          title={title}
          onTitleChange={handleTitleChange}
        />
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-between">
        <span className="text-xs text-muted-foreground">
          {hasChanges ? "Unsaved changes" : ""}
        </span>
        <Button
          size="sm"
          onClick={handleSave}
          disabled={!hasChanges || (!title.trim() && !content.trim())}
        >
          <Save className="h-3.5 w-3.5 mr-1.5" />
          Save
        </Button>
      </div>
    </div>
  );
}

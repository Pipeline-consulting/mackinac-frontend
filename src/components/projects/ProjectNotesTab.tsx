import { StickyNote, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NoteCard } from "./NoteCard";
import type { ProjectNote } from "@/contexts/ProjectsContext";

interface ProjectNotesTabProps {
  notes: ProjectNote[];
  searchQuery: string;
  onNoteClick: (note: ProjectNote) => void;
  onNoteEdit: (note: ProjectNote) => void;
  onNoteDelete: (noteId: string) => void;
  onCreateNew: () => void;
}

export function ProjectNotesTab({
  notes,
  searchQuery,
  onNoteClick,
  onNoteEdit,
  onNoteDelete,
  onCreateNew,
}: ProjectNotesTabProps) {
  // Filter notes based on search
  const filteredNotes = notes.filter((note) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      note.title.toLowerCase().includes(query) ||
      note.content.toLowerCase().includes(query)
    );
  });

  // Sort by most recently updated
  const sortedNotes = [...filteredNotes].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  if (notes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
        <StickyNote className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">
          No notes yet
        </h3>
        <p className="text-muted-foreground text-center mb-4 max-w-sm">
          Create notes to capture your thoughts, research, and ideas for this project.
        </p>
        <Button onClick={onCreateNew}>
          <Plus className="h-4 w-4 mr-2" />
          Create your first note
        </Button>
      </div>
    );
  }

  if (filteredNotes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Search className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-1">
          No matches found
        </h3>
        <p className="text-muted-foreground text-sm max-w-sm">
          Try a different search term.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {sortedNotes.map((note) => (
        <NoteCard
          key={note.id}
          note={note}
          onClick={() => onNoteClick(note)}
          onEdit={() => onNoteEdit(note)}
          onDelete={() => onNoteDelete(note.id)}
        />
      ))}
    </div>
  );
}

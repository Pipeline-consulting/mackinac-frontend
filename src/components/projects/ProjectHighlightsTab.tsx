import { Highlighter, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HighlightCard } from "./HighlightCard";
import type { Highlight } from "@/contexts/HighlightsContext";

interface ProjectHighlightsTabProps {
  highlights: Highlight[];
  searchQuery: string;
  onHighlightClick: (highlight: Highlight) => void;
  onHighlightEdit: (highlight: Highlight) => void;
  onHighlightDelete: (highlightId: string) => void;
}

export function ProjectHighlightsTab({
  highlights,
  searchQuery,
  onHighlightClick,
  onHighlightEdit,
  onHighlightDelete,
}: ProjectHighlightsTabProps) {
  // Filter highlights based on search
  const filteredHighlights = highlights.filter((highlight) => {
    if (!searchQuery.trim()) return true;
    const query = searchQuery.toLowerCase();
    return (
      highlight.text.toLowerCase().includes(query) ||
      highlight.note.toLowerCase().includes(query) ||
      highlight.tags.some(tag => tag.toLowerCase().includes(query))
    );
  });

  // Sort by most recently created
  const sortedHighlights = [...filteredHighlights].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  if (highlights.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
        <Highlighter className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-lg font-medium text-foreground mb-2">
          No highlights yet
        </h3>
        <p className="text-muted-foreground text-center mb-4 max-w-sm">
          Highlights from documents and conversations linked to this project will appear here.
        </p>
      </div>
    );
  }

  if (filteredHighlights.length === 0) {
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
      {sortedHighlights.map((highlight) => (
        <HighlightCard
          key={highlight.id}
          highlight={highlight}
          onClick={() => onHighlightClick(highlight)}
          onEdit={() => onHighlightEdit(highlight)}
          onDelete={() => onHighlightDelete(highlight.id)}
        />
      ))}
    </div>
  );
}

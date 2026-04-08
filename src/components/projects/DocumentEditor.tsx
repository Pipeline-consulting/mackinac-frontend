import { useState, useEffect, useCallback } from "react";
import { Separator } from "@/components/ui/separator";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { TipTapEditor } from "./TipTapEditor";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";

interface DocumentEditorProps {
  document: ProjectDocument;
  onContentChange: (content: string) => void;
  onTitleChange?: (title: string) => void;
  isSaving?: boolean;
  onClose?: () => void;
  defaultProjectId?: string;
}

export function DocumentEditor({ document: doc, onContentChange, onTitleChange, isSaving, onClose, defaultProjectId }: DocumentEditorProps) {
  // Calculate word count from content
  const wordCount = doc.content
    ? doc.content.trim().split(/\s+/).filter(Boolean).length
    : 0;

  // Highlight support
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);

  const handleTextSelection = useCallback(() => {
    const selection = window.getSelection();
    const text = selection?.toString().trim();

    if (text && text.length > 0) {
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();
      if (rect) {
        setSelectedText(text);
        setSelectionPosition({
          x: rect.left + rect.width / 2,
          y: rect.top - 10,
        });
      }
    } else {
      setSelectedText("");
      setSelectionPosition(null);
    }
  }, []);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-selection-tooltip]')) return;

    setTimeout(() => {
      const selection = window.getSelection();
      if (!selection?.toString().trim()) {
        setSelectedText("");
        setSelectionPosition(null);
      }
    }, 100);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mouseup', handleTextSelection);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleTextSelection, handleClickOutside]);

  const handleHighlightClick = () => {
    setTextToHighlight(selectedText);
    setIsHighlightDrawerOpen(true);
  };

  const handleDismissTooltip = () => {
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <div className="h-full flex flex-col bg-card">
      {/* TipTap Editor */}
      <div className="flex-1 overflow-hidden">
        <TipTapEditor
          content={doc.content || ""}
          onChange={onContentChange}
          placeholder="Start writing your document..."
          title={onTitleChange !== undefined ? doc.title : undefined}
          onTitleChange={onTitleChange}
          isSaving={isSaving}
          onClose={onClose}
        />
      </div>

      {/* Document Info - at bottom */}
      <div className="flex items-center gap-3 px-6 py-2 bg-card">
        <span className="text-sm text-muted-foreground">
          {wordCount.toLocaleString()} words
        </span>
        {doc.versions.length > 0 && (
          <>
            <Separator orientation="vertical" className="h-4" />
            <span className="text-sm text-muted-foreground">
              Version {doc.versions.length + 1}
            </span>
          </>
        )}
      </div>

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={handleHighlightClick}
            onDismiss={handleDismissTooltip}
          />
        </div>
      )}

      {/* Highlight Drawer */}
      <HighlightDrawer
        open={isHighlightDrawerOpen}
        onOpenChange={(open) => {
          setIsHighlightDrawerOpen(open);
          if (!open) {
            setTextToHighlight("");
          }
        }}
        selectedText={textToHighlight}
        documentId={`project-doc:${doc.id}`}
        defaultProjectId={defaultProjectId}
        hideProjectSelector={!!defaultProjectId}
      />
    </div>
  );
}

import { useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { X, Minus, GripHorizontal } from "lucide-react";
import type { FloatingWindow } from "@/hooks/useFloatingWindows";
import type { Highlight } from "@/contexts/HighlightsContext";
import type { ProjectDocument } from "@/contexts/ProjectsContext";
import { ResourceTabContent } from "@/components/projects/ResourceTabContent";

interface FloatingResourceWindowProps {
  win: FloatingWindow;
  documents: ProjectDocument[];
  projectId: string;
  isSaving: boolean;
  allTags: string[];
  onClose: (id: string) => void;
  onBringToFront: (id: string) => void;
  onUpdatePosition: (id: string, pos: { x: number; y: number }) => void;
  onUpdateSize: (id: string, size: { width: number; height: number }) => void;
  onContentChange: (docId: string, content: string) => void;
  onTitleChange: (docId: string, title: string) => void;
  onSaveNote: (title: string, content: string) => void;
  onSaveHighlight: (updates: { note: string; color: Highlight["color"]; tags: string[]; projectId: string | null }) => void;
  onDeleteHighlight: (id: string) => void;
  onDownloadFile: (fileId: string) => void;
}

export function FloatingResourceWindow({
  win,
  documents,
  projectId,
  isSaving,
  allTags,
  onClose,
  onBringToFront,
  onUpdatePosition,
  onUpdateSize,
  onContentChange,
  onTitleChange,
  onSaveNote,
  onSaveHighlight,
  onDeleteHighlight,
  onDownloadFile,
}: FloatingResourceWindowProps) {
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const resizeRef = useRef<{ startX: number; startY: number; origW: number; origH: number } | null>(null);

  const handleTitleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onBringToFront(win.id);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: win.position.x,
      origY: win.position.y,
    };
  }, [win.id, win.position, onBringToFront]);

  const handleResizeMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origW: win.size.width,
      origH: win.size.height,
    };
  }, [win.size]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragRef.current) {
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        onUpdatePosition(win.id, {
          x: Math.max(0, dragRef.current.origX + dx),
          y: Math.max(0, dragRef.current.origY + dy),
        });
      }
      if (resizeRef.current) {
        const dx = e.clientX - resizeRef.current.startX;
        const dy = e.clientY - resizeRef.current.startY;
        onUpdateSize(win.id, {
          width: Math.max(320, resizeRef.current.origW + dx),
          height: Math.max(240, resizeRef.current.origH + dy),
        });
      }
    };

    const onMouseUp = () => {
      dragRef.current = null;
      resizeRef.current = null;
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [win.id, onUpdatePosition, onUpdateSize]);

  const content = (
    <div
      className="fixed flex flex-col bg-background border border-border rounded-lg shadow-2xl overflow-hidden"
      style={{
        left: win.position.x,
        top: win.position.y,
        width: win.size.width,
        height: win.size.height,
        zIndex: win.zIndex,
      }}
      onMouseDown={() => onBringToFront(win.id)}
    >
      {/* Title bar */}
      <div
        className="flex items-center gap-2 px-3 h-10 border-b border-border bg-muted/50 cursor-grab active:cursor-grabbing shrink-0 select-none"
        onMouseDown={handleTitleMouseDown}
      >
        <GripHorizontal className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <span className="text-xs font-medium truncate flex-1">{win.tab.title}</span>
        <button
          className="p-1 rounded hover:bg-destructive/10 hover:text-destructive transition-colors shrink-0"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => onClose(win.id)}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ResourceTabContent
          tab={win.tab}
          projectId={projectId}
          documents={documents}
          isSaving={isSaving}
          allTags={allTags}
          onClose={() => onClose(win.id)}
          onContentChange={onContentChange}
          onTitleChange={onTitleChange}
          onSaveNote={onSaveNote}
          onSaveHighlight={onSaveHighlight}
          onDeleteHighlight={onDeleteHighlight}
          onDownloadFile={onDownloadFile}
        />
      </div>

      {/* Resize handle */}
      <div
        className="absolute bottom-0 right-0 w-4 h-4 cursor-se-resize"
        onMouseDown={handleResizeMouseDown}
      >
        <svg className="absolute bottom-0.5 right-0.5 text-muted-foreground" width="10" height="10" viewBox="0 0 10 10">
          <path d="M9 1L1 9M9 5L5 9M9 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}

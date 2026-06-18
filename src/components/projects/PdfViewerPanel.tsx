import { useState, useEffect, useCallback, useRef } from "react";
import "@/lib/pdfWorker";
import { Document, Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ZoomControls } from "@/components/ZoomControls";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { PdfTextSearch } from "@/components/projects/PdfTextSearch";
import type { ProjectFile } from "@/contexts/ProjectsContext";

interface PdfViewerPanelProps {
  file: ProjectFile;
  defaultProjectId?: string;
  onDownload?: () => void;
}

export function PdfViewerPanel({ file, defaultProjectId, onDownload }: PdfViewerPanelProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1.0);

  // Highlighting state
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number; yBottom?: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);

  const documentId = `file:${file.id}`;

  useEffect(() => {
    async function loadPdfUrl() {
      setIsLoading(true);
      setError(null);

      const { data, error: urlError } = await supabase.storage
        .from("project-files")
        .createSignedUrl(file.storagePath, 3600);

      if (urlError || !data?.signedUrl) {
        setError("Failed to load PDF");
        setIsLoading(false);
        return;
      }

      setPdfUrl(data.signedUrl);
      setIsLoading(false);
    }

    loadPdfUrl();
  }, [file.storagePath]);

  // Text selection handler
  const handleTextSelection = useCallback(() => {
    if (isHighlightDrawerOpen) return;

    const selection = window.getSelection();
    const text = selection?.toString().trim();

    if (text && text.length > 0) {
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();

      if (rect) {
        setSelectedText(text);
        setSelectionPosition({
          x: rect.left + rect.width / 2,
          y: rect.top,
          yBottom: rect.bottom,
        });
      }
    } else {
      setSelectedText("");
      setSelectionPosition(null);
    }
  }, [isHighlightDrawerOpen]);

  // Click outside handler
  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-selection-tooltip]")) return;

    setSelectedText("");
    setSelectionPosition(null);
  }, []);

  useEffect(() => {
    document.addEventListener("mouseup", handleTextSelection);
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mouseup", handleTextSelection);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [handleTextSelection, handleClickOutside]);

  const handleHighlightClick = (highlightId: string) => {
    setEditingHighlightId(highlightId);
    setIsHighlightDrawerOpen(true);
  };

  const handleOpenHighlightDrawer = () => {
    setTextToHighlight(selectedText);
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
    setIsHighlightDrawerOpen(true);
  };

  const handleDismissTooltip = () => {
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground text-sm">Loading PDF...</p>
        </div>
      </div>
    );
  }

  if (error || !pdfUrl) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 p-6">
        <FileText className="h-12 w-12 text-muted-foreground/50" />
        <p className="text-muted-foreground text-sm">
          {error || "PDF not found"}
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm font-medium truncate">{file.name}</p>
          </div>
          <ZoomControls
            zoom={scale}
            onZoomIn={() => setScale(s => Math.min(+(s + 0.25).toFixed(2), 2.0))}
            onZoomOut={() => setScale(s => Math.max(+(s - 0.25).toFixed(2), 0.5))}
            onReset={() => setScale(1.0)}
          />
        </div>
        {numPages > 0 && (
          <p className="text-xs text-muted-foreground mt-1">{numPages} {numPages === 1 ? "page" : "pages"}</p>
        )}
      </div>

      <PdfTextSearch containerRef={containerRef} contentVersion={numPages} />

      {/* PDF Content */}
      <ScrollArea className="flex-1">
        <div ref={containerRef} className="px-4 py-3">
          <HighlightedContent
            documentId={documentId}
            onHighlightClick={handleHighlightClick}
          >
            <DocumentLinkWrapper>
              <Document
                file={pdfUrl}
                onLoadSuccess={({ numPages: n }) => setNumPages(n)}
                onLoadError={() => setError("Failed to render PDF")}
                loading={
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  </div>
                }
              >
                {Array.from({ length: numPages }, (_, i) => (
                  <Page
                    key={i}
                    pageNumber={i + 1}
                    renderTextLayer={true}
                    renderAnnotationLayer={true}
                    width={containerRef.current?.clientWidth ? (containerRef.current.clientWidth - 32) * scale : undefined}
                    className="mb-4"
                  />
                ))}
              </Document>
            </DocumentLinkWrapper>
          </HighlightedContent>
        </div>
      </ScrollArea>

      {/* Footer */}
      {onDownload && (
        <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end">
          <Button
            variant="ghost"
            size="sm"
            onClick={onDownload}
            className="h-8 text-xs text-muted-foreground"
          >
            <Download className="h-3.5 w-3.5 mr-1" />
            Download
          </Button>
        </div>
      )}

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={handleOpenHighlightDrawer}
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
            setEditingHighlightId(null);
          }
        }}
        selectedText={textToHighlight}
        documentId={documentId}
        editingHighlightId={editingHighlightId}
        defaultProjectId={defaultProjectId}
      />
    </div>
  );
}

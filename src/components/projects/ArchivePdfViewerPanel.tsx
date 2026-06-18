import { useCallback, useEffect, useRef, useState } from "react";
import "@/lib/pdfWorker";
import { Document, Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Loader2, ExternalLink, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ZoomControls } from "@/components/ZoomControls";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import { PdfTextSearch } from "@/components/projects/PdfTextSearch";

interface ArchivePdfViewerPanelProps {
  archiveId: string;
  pdfStoragePath: string;
  title?: string | null;
  originalUrl?: string | null;
  defaultProjectId?: string;
  onLoadError?: () => void;
}

// Mirrors `PdfViewerPanel` (uploaded-file viewer) so archived PDFs get the
// same text selection + highlight experience users expect from production.
// The pdf.js worker is initialized once in the shared `@/lib/pdfWorker`
// module — do NOT re-initialize it here.
export function ArchivePdfViewerPanel({
  archiveId,
  pdfStoragePath,
  title,
  originalUrl,
  defaultProjectId,
  onLoadError,
}: ArchivePdfViewerPanelProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [scale, setScale] = useState(1.0);
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number; yBottom?: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const documentId = archiveId;

  useEffect(() => {
    let cancelled = false;

    async function loadPdf() {
      setIsLoading(true);
      setError(null);
      setPdfUrl(null);
      setNumPages(0);

      const { data: signedData, error: signedError } = await supabase.storage
        .from("archives")
        .createSignedUrl(pdfStoragePath, 3600);
      if (cancelled) return;
      if (signedError || !signedData?.signedUrl) {
        console.error("Archive PDF signed URL failed", {
          path: pdfStoragePath,
          signedError,
        });
        setError("Archived PDF unavailable");
        setIsLoading(false);
        onLoadError?.();
        return;
      }
      setPdfUrl(signedData.signedUrl);
      setIsLoading(false);
    }

    loadPdf();
    return () => {
      cancelled = true;
    };
  }, [pdfStoragePath, onLoadError]);

  const handleTextSelection = useCallback(() => {
    if (isHighlightDrawerOpen) return;
    const selection = window.getSelection();
    const text = selection?.toString().trim();
    if (!text) {
      setSelectedText("");
      setSelectionPosition(null);
      return;
    }
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    setSelectedText(text);
    setSelectionPosition({ x: rect.left + rect.width / 2, y: rect.top, yBottom: rect.bottom });
  }, [isHighlightDrawerOpen]);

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

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground text-sm">Loading archived PDF...</p>
        </div>
      </div>
    );
  }

  if (error || !pdfUrl) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3 p-6">
        <FileText className="h-12 w-12 text-muted-foreground/50" />
        <p className="text-muted-foreground text-sm">{error || "Archived PDF unavailable"}</p>
        {originalUrl && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => window.open(originalUrl, "_blank", "noreferrer")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open original
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm font-medium truncate">{title || "Archived PDF"}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <ZoomControls
              zoom={scale}
              onZoomIn={() => setScale(s => Math.min(+(s + 0.25).toFixed(2), 2.0))}
              onZoomOut={() => setScale(s => Math.max(+(s - 0.25).toFixed(2), 0.5))}
              onReset={() => setScale(1.0)}
            />
            <a
              href={pdfUrl}
              download={(title?.trim() || "archived") + ".pdf"}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              Download
            </a>
          </div>
        </div>
        {numPages > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {numPages} {numPages === 1 ? "page" : "pages"}
          </p>
        )}
      </div>
      <PdfTextSearch containerRef={containerRef} contentVersion={numPages} />
      <ScrollArea className="flex-1">
        <div ref={containerRef} className="px-4 py-3">
          <HighlightedContent
            documentId={documentId}
            onHighlightClick={(highlightId) => {
              setEditingHighlightId(highlightId);
              setIsHighlightDrawerOpen(true);
            }}
          >
            <Document
              file={pdfUrl}
              onLoadSuccess={({ numPages: pageCount }) => setNumPages(pageCount)}
              onLoadError={(err) => {
                console.error("Archive PDF render failed", err);
                setError("Failed to render archived PDF");
                onLoadError?.();
              }}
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
                  renderTextLayer
                  renderAnnotationLayer={false}
                  width={
                    containerRef.current?.clientWidth
                      ? (containerRef.current.clientWidth - 32) * scale
                      : undefined
                  }
                  className="mb-4"
                />
              ))}
            </Document>
          </HighlightedContent>
        </div>
      </ScrollArea>
      {selectedText && selectionPosition && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={() => {
              setTextToHighlight(selectedText);
              setSelectedText("");
              setSelectionPosition(null);
              window.getSelection()?.removeAllRanges();
              setIsHighlightDrawerOpen(true);
            }}
            onDismiss={() => {
              setSelectedText("");
              setSelectionPosition(null);
              window.getSelection()?.removeAllRanges();
            }}
          />
        </div>
      )}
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

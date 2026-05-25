import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Loader2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface ArchivePdfViewerPanelProps {
  archiveId: string;
  pdfStoragePath: string;
  title?: string | null;
  defaultProjectId?: string;
  onLoadError?: () => void;
}

export function ArchivePdfViewerPanel({
  archiveId,
  pdfStoragePath,
  title,
  defaultProjectId,
  onLoadError,
}: ArchivePdfViewerPanelProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);

  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const documentId = archiveId;

  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;
    async function loadPdf() {
      setIsLoading(true);
      setError(null);
      setRenderFailed(false);

      // Prefer signed URLs (same path used by existing PdfViewerPanel) for
      // maximum compatibility with pdf.js. Fall back to blob download.
      const { data: signedData, error: signedError } = await supabase.storage
        .from("archives")
        .createSignedUrl(pdfStoragePath, 3600);
      if (!signedError && signedData?.signedUrl) {
        if (!cancelled) {
          setPdfUrl(signedData.signedUrl);
          setIsLoading(false);
        }
        return;
      }

      const { data, error: downloadError } = await supabase.storage
        .from("archives")
        .download(pdfStoragePath);
      if (downloadError || !data) {
        if (!cancelled) {
          setError("Failed to load archived PDF");
          setIsLoading(false);
          onLoadError?.();
        }
        return;
      }
      activeUrl = URL.createObjectURL(data);
      if (!cancelled) {
        setPdfUrl(activeUrl);
        setIsLoading(false);
      }
    }
    loadPdf();
    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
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
    setSelectionPosition({
      x: rect.left + rect.width / 2,
      y: rect.top - 10,
    });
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
      <div className="flex items-center justify-center h-full px-6">
        <p className="text-sm text-muted-foreground">{error || "Archived PDF unavailable"}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
          <p className="text-sm font-medium truncate">{title || "Archived PDF"}</p>
        </div>
        {numPages > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {numPages} {numPages === 1 ? "page" : "pages"}
          </p>
        )}
      </div>
      <ScrollArea className="flex-1">
        <div ref={containerRef} className="px-4 py-3">
          {renderFailed ? (
            <iframe
              src={pdfUrl}
              title={title || "Archived PDF"}
              className="w-full min-h-[80vh] border rounded-md bg-background"
            />
          ) : (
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
              onLoadError={() => {
                // Some PDFs fail parsing in pdf.js but still render fine in
                // the browser's native PDF viewer. Keep the user on PDF mode.
                setRenderFailed(true);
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
                  width={containerRef.current?.clientWidth ? containerRef.current.clientWidth - 32 : undefined}
                  className="mb-4"
                />
              ))}
            </Document>
          </HighlightedContent>
          )}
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

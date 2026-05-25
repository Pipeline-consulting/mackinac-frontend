import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Globe,
  FileText,
  ExternalLink,
  File,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";
import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";

interface WebsiteViewerPanelProps {
  archiveId: string;
  url?: string;
  defaultProjectId?: string;
}

// "saved" backs the highlightable snapshot view; the user-facing label is
// "Website" since the live cross-origin iframe view has been removed.
type ViewMode = "saved" | "text" | "pdf";

export function WebsiteViewerPanel({
  archiveId,
  url,
  defaultProjectId,
}: WebsiteViewerPanelProps) {
  const [originalUrl, setOriginalUrl] = useState<string | null>(url || null);
  const [archiveTitle, setArchiveTitle] = useState<string | null>(null);
  const [pdfStoragePath, setPdfStoragePath] = useState<string | null>(null);
  const [captureFormat, setCaptureFormat] = useState<string | null>(null);
  const [pdfLoadError, setPdfLoadError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("saved");
  const isSourcePdfArchive = captureFormat === "source-pdf";

  // Load archive metadata once and opportunistically switch to PDF mode when
  // the archive JSON contains `pdfStoragePath`.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data: record, error: recordError } = await supabase
          .from("url_archives")
          .select("original_url,title,storage_path")
          .eq("id", archiveId)
          .single();
        if (recordError || !record) return;
        if (record.original_url && !originalUrl && !cancelled) {
          setOriginalUrl(record.original_url);
        }
        if (!cancelled) {
          setArchiveTitle(record.title || null);
        }
        const { data: fileData, error: fileError } = await supabase.storage
          .from("archives")
          .download(record.storage_path);
        if (fileError || !fileData || cancelled) return;
        const raw = await fileData.text();
        const parsed = JSON.parse(raw) as {
          pdfStoragePath?: unknown;
          captureFormat?: unknown;
        };
        if (
          typeof parsed.pdfStoragePath === "string" &&
          parsed.pdfStoragePath.trim()
        ) {
          setPdfStoragePath(parsed.pdfStoragePath);
          setPdfLoadError(null);
        }
        if (typeof parsed.captureFormat === "string") {
          setCaptureFormat(parsed.captureFormat);
          if (
            parsed.captureFormat === "source-pdf" &&
            typeof parsed.pdfStoragePath === "string"
          ) {
            setViewMode("pdf");
          } else if (
            typeof parsed.pdfStoragePath === "string" &&
            !cancelled
          ) {
            // Rendered HTML archives that also captured a PDF default to the
            // snapshot view but make the PDF toggle available.
            setViewMode((mode) => (mode === "saved" ? "saved" : mode));
          }
        }
      } catch (err) {
        console.error("Failed to resolve archive URL:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [archiveId, originalUrl]);

  // If the saved snapshot can't be loaded (e.g. older archives without an
  // HTML file), gracefully fall back to the readable Text view.
  const handleSnapshotUnavailable = useCallback(() => {
    setViewMode((mode) => (mode === "saved" ? "text" : mode));
  }, []);

  const handlePdfUnavailable = useCallback(() => {
    setPdfLoadError("Archived PDF unavailable.");
  }, []);

  const showPdfPanel = viewMode === "pdf" && !!pdfStoragePath;

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="shrink-0 border-b border-border px-3 py-2 flex items-center justify-between">
        {isSourcePdfArchive ? (
          <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
            <Button
              variant="secondary"
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => setViewMode("pdf")}
            >
              <File className="h-3.5 w-3.5" />
              PDF
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
            <Button
              variant={viewMode === "saved" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => setViewMode("saved")}
            >
              <Globe className="h-3.5 w-3.5" />
              Website
            </Button>
            <Button
              variant={viewMode === "text" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => setViewMode("text")}
            >
              <FileText className="h-3.5 w-3.5" />
              Text
            </Button>
            {pdfStoragePath && (
              <Button
                variant={viewMode === "pdf" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 text-xs gap-1.5"
                onClick={() => {
                  setPdfLoadError(null);
                  setViewMode("pdf");
                }}
              >
                <File className="h-3.5 w-3.5" />
                PDF
              </Button>
            )}
          </div>
        )}
        {originalUrl && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-muted-foreground gap-1"
            onClick={() => window.open(originalUrl, "_blank", "noreferrer")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open original
          </Button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 relative">
        {pdfLoadError && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 rounded-md border bg-background px-3 py-1 text-xs text-muted-foreground">
            {pdfLoadError}
          </div>
        )}
        {showPdfPanel ? (
          <ArchivePdfViewerPanel
            archiveId={archiveId}
            pdfStoragePath={pdfStoragePath!}
            title={archiveTitle}
            originalUrl={originalUrl}
            defaultProjectId={defaultProjectId}
            onLoadError={handlePdfUnavailable}
          />
        ) : viewMode === "saved" ? (
          <IframeArchivedView
            archiveId={archiveId}
            defaultProjectId={defaultProjectId}
            onSnapshotUnavailable={handleSnapshotUnavailable}
          />
        ) : (
          <ArchiveViewerPanel
            archiveId={archiveId}
            defaultProjectId={defaultProjectId}
          />
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FileText, Loader2, ExternalLink, Download } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ArchivePdfViewerPanelProps {
  archiveId: string;
  pdfStoragePath: string;
  title?: string | null;
  originalUrl?: string | null;
  onLoadError?: () => void;
}

// Renders archived PDFs through the browser's native <iframe> viewer using a
// short-lived Supabase signed URL. Native rendering is dramatically more
// resilient than react-pdf for arbitrary source PDFs (no worker setup, no
// Vite asset path coupling, and the same defaults users already trust in
// their browser). We intentionally do NOT initialize `pdfjs` here — having
// two modules touch `pdfjs.GlobalWorkerOptions.workerSrc` was racing with
// react-pdf's own default and silently breaking the uploaded-file PDF view.
export function ArchivePdfViewerPanel({
  archiveId: _archiveId,
  pdfStoragePath,
  title,
  originalUrl,
  onLoadError,
}: ArchivePdfViewerPanelProps) {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let revokeUrl: string | null = null;

    async function loadPdf() {
      setIsLoading(true);
      setError(null);

      const { data: signedData, error: signedError } = await supabase.storage
        .from("archives")
        .createSignedUrl(pdfStoragePath, 3600);
      if (!cancelled && !signedError && signedData?.signedUrl) {
        setPdfUrl(signedData.signedUrl);
        setIsLoading(false);
        return;
      }

      const { data, error: downloadError } = await supabase.storage
        .from("archives")
        .download(pdfStoragePath);
      if (cancelled) return;
      if (downloadError || !data) {
        console.error("Archive PDF download failed", {
          path: pdfStoragePath,
          signedError,
          downloadError,
        });
        setError("Archived PDF unavailable");
        setIsLoading(false);
        onLoadError?.();
        return;
      }
      revokeUrl = URL.createObjectURL(data);
      setPdfUrl(revokeUrl);
      setIsLoading(false);
    }

    loadPdf();
    return () => {
      cancelled = true;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [pdfStoragePath, onLoadError]);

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

  const downloadName = title?.trim() || "archived.pdf";

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 border-b border-border px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
          <p className="text-sm font-medium truncate">{title || "Archived PDF"}</p>
        </div>
        <a
          href={pdfUrl}
          download={downloadName}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Download className="h-3.5 w-3.5" />
          Download
        </a>
      </div>
      <div className="flex-1 min-h-0 bg-muted/30">
        <iframe
          key={pdfUrl}
          src={pdfUrl}
          title={title || "Archived PDF"}
          className="w-full h-full border-0"
        />
      </div>
    </div>
  );
}

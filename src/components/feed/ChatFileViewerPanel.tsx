import { useEffect, useRef, useState } from "react";
import "@/lib/pdfWorker";
import { Document, Page } from "react-pdf";
import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";
import { FileText, Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ZoomControls } from "@/components/ZoomControls";

interface ChatFileViewerPanelProps {
  url: string;
  name: string;
}

function isPdf(url: string, name: string): boolean {
  return /\.pdf(?:[?#]|$)/i.test(name) || /\.pdf(?:[?#]|$)/i.test(url);
}

function isImage(url: string, name: string): boolean {
  return /\.(?:png|jpe?g)(?:[?#]|$)/i.test(name) || /\.(?:png|jpe?g)(?:[?#]|$)/i.test(url);
}

/** Renders a chat citation's uploaded file (PDF/image) in the side panel instead of a new tab. */
export function ChatFileViewerPanel({ url, name }: ChatFileViewerPanelProps) {
  const [numPages, setNumPages] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1.0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setNumPages(0);
    setError(null);
    setScale(1.0);
  }, [url, name]);

  const pdf = isPdf(url, name);
  const image = isImage(url, name);

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 border-b border-border px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
            <p className="text-sm font-medium truncate" title={name}>{name}</p>
          </div>
          {pdf && (
            <ZoomControls
              zoom={scale}
              onZoomIn={() => setScale((s) => Math.min(+(s + 0.25).toFixed(2), 2.0))}
              onZoomOut={() => setScale((s) => Math.max(+(s - 0.25).toFixed(2), 0.5))}
              onReset={() => setScale(1.0)}
            />
          )}
        </div>
        {pdf && numPages > 0 && (
          <p className="text-xs text-muted-foreground mt-1">
            {numPages} {numPages === 1 ? "page" : "pages"}
          </p>
        )}
      </div>

      <ScrollArea className="flex-1">
        <div ref={containerRef} className="px-4 py-3">
          {image ? (
            <img src={url} alt={name} className="max-w-full mx-auto rounded" />
          ) : pdf ? (
            error ? (
              <div className="flex flex-col items-center justify-center gap-3 p-6">
                <FileText className="h-12 w-12 text-muted-foreground/50" />
                <p className="text-muted-foreground text-sm">{error}</p>
              </div>
            ) : (
              <Document
                file={url}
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
            )
          ) : (
            <div className="flex flex-col items-center justify-center gap-3 p-6">
              <FileText className="h-12 w-12 text-muted-foreground/50" />
              <p className="text-muted-foreground text-sm">Preview not available for this file type.</p>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end">
        <Button variant="ghost" size="sm" asChild className="h-8 text-xs text-muted-foreground">
          <a href={url} download={name} target="_blank" rel="noopener noreferrer">
            <Download className="h-3.5 w-3.5 mr-1" />
            Download
          </a>
        </Button>
      </div>
    </div>
  );
}

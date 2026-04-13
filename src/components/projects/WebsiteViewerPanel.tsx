import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Globe, FileText, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";

interface WebsiteViewerPanelProps {
  archiveId: string;
  url?: string;
  defaultProjectId?: string;
}

export function WebsiteViewerPanel({ archiveId, url, defaultProjectId }: WebsiteViewerPanelProps) {
  const [htmlContent, setHtmlContent] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(url || null);
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"website" | "text">("website");
  const [iframeLoaded, setIframeLoaded] = useState(false);

  useEffect(() => {
    async function loadArchive() {
      try {
        const { data: record } = await supabase
          .from("url_archives")
          .select("storage_path, original_url")
          .eq("id", archiveId)
          .single();

        if (!record) {
          setIsLoading(false);
          return;
        }

        if (!originalUrl) setOriginalUrl(record.original_url);

        // Fetch the JSON to get the htmlStoragePath
        const { data: fileData } = await supabase.storage
          .from("archives")
          .download(record.storage_path);

        if (fileData) {
          const parsed = JSON.parse(await fileData.text());
          const htmlPath = parsed.htmlStoragePath;
          if (htmlPath) {
            const { data: htmlFile } = await supabase.storage
              .from("archives")
              .download(htmlPath);
            if (htmlFile) {
              setHtmlContent(await htmlFile.text());
            }
          }
        }
      } catch (err) {
        console.error("Failed to load archive:", err);
      } finally {
        setIsLoading(false);
      }
    }

    loadArchive();
  }, [archiveId]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // No HTML stored (old archive) — fall back to text view
  if (!htmlContent) {
    return <ArchiveViewerPanel archiveId={archiveId} defaultProjectId={defaultProjectId} />;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="shrink-0 border-b border-border px-3 py-2 flex items-center justify-between">
        <div className="flex items-center gap-1 bg-muted rounded-md p-0.5">
          <Button
            variant={viewMode === "website" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => { setViewMode("website"); setIframeLoaded(false); }}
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
        </div>
        {originalUrl && (
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-muted-foreground gap-1"
            onClick={() => window.open(originalUrl, "_blank")}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open original
          </Button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 relative">
        {viewMode === "website" ? (
          <>
            {!iframeLoaded && (
              <div className="absolute inset-0 flex items-center justify-center bg-background z-10">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
            <iframe
              srcDoc={htmlContent}
              sandbox="allow-scripts allow-popups"
              className="w-full h-full border-0"
              onLoad={() => setIframeLoaded(true)}
            />
          </>
        ) : (
          <ArchiveViewerPanel archiveId={archiveId} defaultProjectId={defaultProjectId} />
        )}
      </div>
    </div>
  );
}

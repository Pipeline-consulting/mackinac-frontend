import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Globe,
  FileText,
  ExternalLink,
  Loader2,
  Highlighter,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";

interface WebsiteViewerPanelProps {
  archiveId: string;
  url?: string;
  defaultProjectId?: string;
}

type ViewMode = "website" | "saved" | "text";

export function WebsiteViewerPanel({
  archiveId,
  url,
  defaultProjectId,
}: WebsiteViewerPanelProps) {
  const [originalUrl, setOriginalUrl] = useState<string | null>(url || null);
  const [isResolvingUrl, setIsResolvingUrl] = useState(!url);
  const [viewMode, setViewMode] = useState<ViewMode>("website");
  const [iframeLoaded, setIframeLoaded] = useState(false);

  // Backfill the live URL from the archive record if a `url` prop wasn't
  // supplied. Rendering the live page is preferred over the captured HTML
  // because modern SPAs (Next.js, Nuxt, etc.) can't bootstrap inside a
  // sandboxed `srcDoc` iframe — they throw `localStorage` / `cookie`
  // SecurityErrors and surface their own "Application error" overlay.
  useEffect(() => {
    if (originalUrl) {
      setIsResolvingUrl(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setIsResolvingUrl(true);
      try {
        const { data: record } = await supabase
          .from("url_archives")
          .select("original_url")
          .eq("id", archiveId)
          .single();
        if (cancelled) return;
        if (record?.original_url) setOriginalUrl(record.original_url);
      } catch (err) {
        console.error("Failed to resolve archive URL:", err);
      } finally {
        if (!cancelled) setIsResolvingUrl(false);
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

  if (isResolvingUrl) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // No usable live URL — fall back to the readable archived text view.
  if (!originalUrl) {
    return (
      <ArchiveViewerPanel
        archiveId={archiveId}
        defaultProjectId={defaultProjectId}
      />
    );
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
            onClick={() => {
              setViewMode("website");
              setIframeLoaded(false);
            }}
          >
            <Globe className="h-3.5 w-3.5" />
            Website
          </Button>
          <Button
            variant={viewMode === "saved" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => setViewMode("saved")}
            title="Highlightable saved snapshot"
          >
            <Highlighter className="h-3.5 w-3.5" />
            Saved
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
        <Button
          variant="ghost"
          size="sm"
          className="h-7 text-xs text-muted-foreground gap-1"
          onClick={() => window.open(originalUrl, "_blank", "noreferrer")}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open original
        </Button>
      </div>

      {/* Hint shown only on the live website view, where cross-origin
          restrictions prevent text selection/highlighting. */}
      {viewMode === "website" && (
        <div className="shrink-0 border-b border-border/60 px-3 py-1.5 text-[11px] text-muted-foreground bg-muted/30 flex items-center gap-2">
          <Highlighter className="h-3 w-3" />
          <span>
            To highlight text from this page, switch to the{" "}
            <button
              type="button"
              className="underline underline-offset-2 hover:text-foreground"
              onClick={() => setViewMode("saved")}
            >
              Saved
            </button>{" "}
            view.
          </span>
        </div>
      )}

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
              key={originalUrl}
              src={originalUrl}
              title="Website preview"
              sandbox="allow-scripts allow-popups allow-forms allow-same-origin"
              referrerPolicy="no-referrer"
              className="w-full h-full border-0 bg-background"
              onLoad={() => setIframeLoaded(true)}
            />
          </>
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

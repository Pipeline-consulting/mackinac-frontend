import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Globe,
  FileText,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ArchiveViewerPanel } from "@/components/projects/ArchiveViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";

interface WebsiteViewerPanelProps {
  archiveId: string;
  url?: string;
  defaultProjectId?: string;
}

// "saved" backs the highlightable snapshot view; the user-facing label is
// "Website" since the live cross-origin iframe view has been removed.
type ViewMode = "saved" | "text";

export function WebsiteViewerPanel({
  archiveId,
  url,
  defaultProjectId,
}: WebsiteViewerPanelProps) {
  const [originalUrl, setOriginalUrl] = useState<string | null>(url || null);
  const [viewMode, setViewMode] = useState<ViewMode>("saved");

  // Backfill the live URL from the archive record if a `url` prop wasn't
  // supplied. The URL is only used to power the top-right "Open original"
  // link now — rendering of the panel no longer waits on it.
  useEffect(() => {
    if (originalUrl) return;
    let cancelled = false;
    (async () => {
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

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="shrink-0 border-b border-border px-3 py-2 flex items-center justify-between">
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
        </div>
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
        {viewMode === "saved" ? (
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

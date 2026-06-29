import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { CandidateResource } from "@/types/resourceTab";

interface CandidateResourcePanelProps {
  candidate: CandidateResource;
  projectId: string;
  onApprove: (runId: string, resourceId: string) => void;
  onReject: (runId: string, resourceId: string) => void;
  onClose: () => void;
}

/**
 * Preview panel for a single `resource_finder` task outcome link.
 *
 * Cross-origin sites overwhelmingly block live `iframe src=...` embedding via
 * `X-Frame-Options` / CSP `frame-ancestors`, which surfaced as "refused to
 * connect" errors. We never embed the live URL: instead we always show a
 * server-side snapshot (the same archive pipeline used for saved resources).
 * When the task pre-archived the link, `candidate.archiveId` is already set and
 * the snapshot loads instantly; otherwise we archive it lazily on open.
 */
export function CandidateResourcePanel({
  candidate,
  projectId,
  onApprove,
  onReject,
  onClose,
}: CandidateResourcePanelProps) {
  const { runId, resourceId, url, title, description, status, archiveId: preArchiveId } =
    candidate;

  const [archiveId, setArchiveId] = useState<string | null>(preArchiveId ?? null);
  const [archivePdfPath, setArchivePdfPath] = useState<string | null>(null);
  const [archiveText, setArchiveText] = useState<string | null>(null);
  const [snapshotUnavailable, setSnapshotUnavailable] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const resolveRequestedRef = useRef(false);

  // Reset transient state whenever the candidate URL (or its pre-archive)
  // changes, e.g. when a different resource opens into the same tab slot.
  useEffect(() => {
    setArchiveId(preArchiveId ?? null);
    setArchivePdfPath(null);
    setArchiveText(null);
    setSnapshotUnavailable(false);
    setArchiveError(null);
    setIsResolving(false);
    resolveRequestedRef.current = false;
  }, [url, preArchiveId]);

  // Resolve the archive: reuse the task's pre-archived snapshot when present,
  // otherwise archive on demand. Either way we read the JSON manifest to detect
  // PDFs (rendered by react-pdf) and to keep a readable-text fallback.
  useEffect(() => {
    if (archivePdfPath || archiveText) return;
    if (resolveRequestedRef.current) return;
    resolveRequestedRef.current = true;

    let cancelled = false;
    (async () => {
      setIsResolving(true);
      setArchiveError(null);
      try {
        let resolvedId = preArchiveId ?? null;
        if (!resolvedId) {
          const { data, error } = await supabase.functions.invoke("archive-url", {
            body: {
              url,
              projectId,
              title: title || undefined,
            },
          });
          if (cancelled) return;
          if (error || !data?.archiveId) {
            throw new Error(
              error?.message || "Could not archive this URL for preview."
            );
          }
          resolvedId = data.archiveId as string;
          setArchiveId(resolvedId);
        }

        const { data: record, error: recordError } = await supabase
          .from("url_archives")
          .select("storage_path")
          .eq("id", resolvedId)
          .single();
        if (cancelled) return;
        if (recordError || !record?.storage_path) {
          throw new Error(recordError?.message || "Archive metadata missing.");
        }

        const { data: file, error: fileError } = await supabase.storage
          .from("archives")
          .download(record.storage_path);
        if (cancelled) return;
        if (fileError || !file) {
          throw new Error(fileError?.message || "Could not download archive.");
        }

        const parsed = JSON.parse(await file.text());
        const pdfPath: string | undefined =
          typeof parsed.pdfStoragePath === "string" && parsed.pdfStoragePath.trim()
            ? parsed.pdfStoragePath
            : undefined;
        if (pdfPath) {
          // PDFs win over HTML — Chrome blocks raw cross-origin PDF iframes and
          // react-pdf gives inline rendering, text selection, and highlights.
          setArchivePdfPath(pdfPath);
        }
        if (typeof parsed.textContent === "string" && parsed.textContent.trim()) {
          setArchiveText(parsed.textContent);
        }
      } catch (err) {
        if (cancelled) return;
        setArchiveError(
          err instanceof Error ? err.message : "Failed to load archived preview."
        );
      } finally {
        if (!cancelled) setIsResolving(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url, projectId, title, preArchiveId, archivePdfPath, archiveText]);

  const handleApprove = () => onApprove(runId, resourceId);
  const handleReject = () => onReject(runId, resourceId);
  const handleRetry = () => {
    resolveRequestedRef.current = false;
    setArchiveId(preArchiveId ?? null);
    setArchivePdfPath(null);
    setArchiveText(null);
    setSnapshotUnavailable(false);
    setArchiveError(null);
  };

  const isPending = status === "pending";

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="shrink-0 border-b border-border px-3 py-2 flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{title}</p>
          <p className="truncate text-[11px] text-muted-foreground">{url}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 h-7 text-xs text-muted-foreground gap-1"
          onClick={() => window.open(url, "_blank", "noreferrer")}
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Open original
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 h-7 w-7 p-0 text-muted-foreground"
          onClick={onClose}
          aria-label="Close preview"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {description && (
        <div className="shrink-0 px-3 py-2 border-b border-border/60 text-xs text-muted-foreground">
          {description}
        </div>
      )}

      {/* Content */}
      <div className="flex-1 min-h-0 relative">
        <ArchivedView
          isLoading={isResolving}
          archiveId={archiveId}
          pdfStoragePath={archivePdfPath}
          text={archiveText}
          snapshotUnavailable={snapshotUnavailable}
          originalUrl={url}
          title={title}
          projectId={projectId}
          error={archiveError}
          onSnapshotUnavailable={() => setSnapshotUnavailable(true)}
          onRetry={handleRetry}
        />
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-border px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 text-[11px] text-muted-foreground">
          {!isPending && status === "approved" && (
            <span className="text-emerald-600">Added to resources</span>
          )}
          {!isPending && status === "rejected" && <span>Rejected</span>}
        </div>
        <div className="shrink-0 flex items-center gap-2">
          {isPending ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={handleReject}
              >
                <X className="h-3.5 w-3.5" />
                Reject
              </Button>
              <Button size="sm" className="gap-1.5" onClick={handleApprove}>
                <Check className="h-3.5 w-3.5" />
                Add to resources
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ArchivedViewProps {
  isLoading: boolean;
  archiveId: string | null;
  pdfStoragePath: string | null;
  text: string | null;
  snapshotUnavailable: boolean;
  originalUrl: string;
  title: string;
  projectId: string;
  error: string | null;
  onSnapshotUnavailable: () => void;
  onRetry: () => void;
}

function ArchivedView({
  isLoading,
  archiveId,
  pdfStoragePath,
  text,
  snapshotUnavailable,
  originalUrl,
  title,
  projectId,
  error,
  onSnapshotUnavailable,
  onRetry,
}: ArchivedViewProps) {
  if (isLoading) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-xs">Capturing a snapshot for preview…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground max-w-sm">{error}</p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  }

  // PDFs win over HTML/text — same react-pdf viewer the Resources tab uses.
  if (pdfStoragePath && archiveId) {
    return (
      <ArchivePdfViewerPanel
        archiveId={archiveId}
        pdfStoragePath={pdfStoragePath}
        title={title}
        originalUrl={originalUrl}
        defaultProjectId={projectId}
        onLoadError={onRetry}
      />
    );
  }

  // Same-origin snapshot iframe (with highlight + search) used for saved
  // resources, so blocked third-party sites still preview reliably.
  if (archiveId && !snapshotUnavailable) {
    return (
      <IframeArchivedView
        archiveId={archiveId}
        defaultProjectId={projectId}
        onSnapshotUnavailable={onSnapshotUnavailable}
      />
    );
  }

  if (text) {
    return (
      <div className="absolute inset-0 overflow-y-auto px-6 py-4">
        <pre
          className={cn(
            "whitespace-pre-wrap break-words text-sm leading-relaxed",
            "font-sans text-foreground"
          )}
        >
          {text}
        </pre>
      </div>
    );
  }

  return null;
}

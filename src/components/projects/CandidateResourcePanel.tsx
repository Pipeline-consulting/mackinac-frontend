import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  ShieldAlert,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import type { CandidateResource } from "@/types/resourceTab";
import {
  isIframeFramingBlocked,
  isIframeIntermediateLoad,
} from "@/utils/iframeEmbedDetection";

const IFRAME_LOAD_TIMEOUT_MS = 4000;
const ARCHIVE_TIMEOUT_MS = 45000;

type ViewMode = "website" | "archived";

/** Session cache so revisiting the same URL skips a second edge-function call. */
const embeddableByUrl = new Map<string, boolean>();

async function fetchEmbeddable(url: string): Promise<boolean> {
  const cached = embeddableByUrl.get(url);
  if (cached !== undefined) return cached;

  try {
    const { data, error } = await supabase.functions.invoke("check-embeddable", {
      body: { url },
    });
    if (error) {
      embeddableByUrl.set(url, true);
      return true;
    }
    const embeddable = data?.embeddable !== false;
    embeddableByUrl.set(url, embeddable);
    return embeddable;
  } catch {
    embeddableByUrl.set(url, true);
    return true;
  }
}

// Cheap, sync detection of URLs that are almost certainly PDFs. We use this to
// skip the live cross-origin iframe (which Chrome blocks for PDFs anyway) and
// jump directly to the archived-PDF fallback rendered with react-pdf.
function isLikelyPdfUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    return u.pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

interface CandidateResourcePanelProps {
  candidate: CandidateResource;
  projectId: string;
  onApprove: (runId: string, resourceId: string) => void;
  onReject: (runId: string, resourceId: string) => void;
  onClose: () => void;
}

export function CandidateResourcePanel({
  candidate,
  projectId,
  onApprove,
  onReject,
  onClose,
}: CandidateResourcePanelProps) {
  const { runId, resourceId, url, title, description, status } = candidate;
  const isPdfUrl = isLikelyPdfUrl(url);

  const [viewMode, setViewMode] = useState<ViewMode>(
    isPdfUrl ? "archived" : "website"
  );
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeBlocked, setIframeBlocked] = useState(false);
  /** null = pre-flight header check in flight; true/false = check settled */
  const [liveEmbedAllowed, setLiveEmbedAllowed] = useState<boolean | null>(
    isPdfUrl ? false : null
  );

  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [archiveHtml, setArchiveHtml] = useState<string | null>(null);
  const [archiveText, setArchiveText] = useState<string | null>(null);
  const [archivePdfPath, setArchivePdfPath] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const archiveRequestedRef = useRef(false);

  // Reset transient state whenever the candidate URL changes (e.g., user
  // opens a different resource into the same tab id slot).
  useEffect(() => {
    const pdf = isLikelyPdfUrl(url);
    setViewMode(pdf ? "archived" : "website");
    setIframeLoaded(false);
    setIframeBlocked(false);
    setLiveEmbedAllowed(pdf ? false : null);
    setArchiveId(null);
    setArchiveHtml(null);
    setArchiveText(null);
    setArchivePdfPath(null);
    setArchiveError(null);
    setIsArchiving(false);
    archiveRequestedRef.current = false;
  }, [url]);

  // Pre-flight framing header check before mounting the live iframe.
  useEffect(() => {
    if (isPdfUrl) return;

    let cancelled = false;
    setLiveEmbedAllowed(null);

    (async () => {
      const embeddable = await fetchEmbeddable(url);
      if (cancelled) return;

      setLiveEmbedAllowed(embeddable);
      if (!embeddable) {
        setIframeBlocked(true);
        setViewMode("archived");
        toast.message("This site blocks embedding", {
          description: "Showing an archived snapshot instead.",
        });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [url, isPdfUrl]);

  // Auto-detect iframe blocking. If `onLoad` doesn't fire within the timeout,
  // assume the site refuses to embed and switch to the archived fallback.
  // Known-PDF URLs skip this entirely because they default to archived mode
  // and never mount the live iframe.
  useEffect(() => {
    if (isPdfUrl) return;
    if (viewMode !== "website") return;
    if (liveEmbedAllowed !== true) return;
    if (iframeLoaded || iframeBlocked) return;
    const timer = setTimeout(() => {
      setIframeBlocked(true);
      setViewMode("archived");
      toast.message("This site blocks embedding", {
        description: "Showing an archived snapshot instead.",
      });
    }, IFRAME_LOAD_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [viewMode, liveEmbedAllowed, iframeLoaded, iframeBlocked, isPdfUrl]);

  // Lazily archive the URL the first time the user lands in archived mode.
  useEffect(() => {
    if (viewMode !== "archived") return;
    if (archivePdfPath || archiveHtml || archiveText) return;
    if (archiveRequestedRef.current) return;
    archiveRequestedRef.current = true;

    let cancelled = false;
    let archiveTimeoutId: ReturnType<typeof setTimeout> | undefined;

    (async () => {
      setIsArchiving(true);
      setArchiveError(null);

      archiveTimeoutId = setTimeout(() => {
        cancelled = true;
        setIsArchiving(false);
        setArchiveError("This page is taking too long to load.");
      }, ARCHIVE_TIMEOUT_MS);

      try {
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
        setArchiveId(data.archiveId);

        const { data: record, error: recordError } = await supabase
          .from("url_archives")
          .select("storage_path")
          .eq("id", data.archiveId)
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
        const htmlPath: string | undefined = parsed.htmlStoragePath;
        const fallbackText: string =
          typeof parsed.textContent === "string" ? parsed.textContent : "";

        // PDFs take priority — the dedicated react-pdf viewer handles them
        // far better than the HTML/text fallbacks (and Chrome blocks raw
        // iframe embeds of cross-origin PDFs).
        if (pdfPath) {
          setArchivePdfPath(pdfPath);
          return;
        }

        if (htmlPath) {
          const { data: htmlFile } = await supabase.storage
            .from("archives")
            .download(htmlPath);
          if (cancelled) return;
          if (htmlFile) {
            setArchiveHtml(await htmlFile.text());
            setArchiveText(fallbackText || null);
            return;
          }
        }
        if (fallbackText) {
          setArchiveText(fallbackText);
          return;
        }
        throw new Error("Archive contained no readable content.");
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load archived preview.";
        setArchiveError(message);
      } finally {
        clearTimeout(archiveTimeoutId);
        setIsArchiving(false);
      }
    })();

    return () => {
      cancelled = true;
      clearTimeout(archiveTimeoutId);
    };
  }, [viewMode, archivePdfPath, archiveHtml, archiveText, url, projectId, title]);

  const handleApprove = () => onApprove(runId, resourceId);
  const handleReject = () => onReject(runId, resourceId);
  const openOriginal = () => window.open(url, "_blank", "noreferrer");

  const handleIframeLoad = (iframe: HTMLIFrameElement) => {
    if (isIframeIntermediateLoad(iframe)) return;
    if (isIframeFramingBlocked(iframe)) {
      setIframeBlocked(true);
      setViewMode("archived");
      toast.message("This site blocks embedding", {
        description: "Showing an archived snapshot instead.",
      });
      return;
    }
    setIframeLoaded(true);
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
        <div className="shrink-0 flex items-center gap-1 bg-muted rounded-md p-0.5">
          {!isPdfUrl && (
            <Button
              variant={viewMode === "website" ? "secondary" : "ghost"}
              size="sm"
              className="h-7 text-xs gap-1.5"
              onClick={() => {
                if (embeddableByUrl.get(url) === false) {
                  setViewMode("archived");
                  return;
                }
                setViewMode("website");
                setIframeLoaded(false);
              }}
            >
              <Globe className="h-3.5 w-3.5" />
              Website
            </Button>
          )}
          <Button
            variant={viewMode === "archived" ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs gap-1.5"
            onClick={() => setViewMode("archived")}
          >
            <FileText className="h-3.5 w-3.5" />
            {isPdfUrl ? "PDF" : "Archived"}
          </Button>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="shrink-0 h-7 text-xs text-muted-foreground gap-1"
          onClick={openOriginal}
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
        {viewMode === "website" ? (
          <>
            {(!iframeLoaded && !iframeBlocked) || liveEmbedAllowed === null ? (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background text-muted-foreground">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs">Loading {new URL(url).hostname}…</span>
              </div>
            ) : null}
            {liveEmbedAllowed === true && (
              <iframe
                key={url}
                src={url}
                title={title}
                sandbox="allow-scripts allow-popups allow-forms allow-same-origin"
                referrerPolicy="no-referrer"
                className="w-full h-full border-0 bg-background"
                onLoad={(e) => handleIframeLoad(e.currentTarget)}
              />
            )}
          </>
        ) : (
          <ArchivedView
            isLoading={isArchiving}
            html={archiveHtml}
            text={archiveText}
            pdfStoragePath={archivePdfPath}
            archiveId={archiveId}
            originalUrl={url}
            title={title}
            projectId={projectId}
            error={archiveError}
            embedBlocked={iframeBlocked}
            onOpenOriginal={openOriginal}
            onRetry={() => {
              archiveRequestedRef.current = false;
              setArchiveId(null);
              setArchiveHtml(null);
              setArchiveText(null);
              setArchivePdfPath(null);
              setArchiveError(null);
            }}
          />
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-border px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 text-[11px] text-muted-foreground">
          {iframeBlocked && viewMode === "archived" && (
            <span className="inline-flex items-center gap-1">
              <ShieldAlert className="h-3.5 w-3.5" />
              Original site refused to embed
            </span>
          )}
          {!isPending && status === "approved" && (
            <span className="text-emerald-600">Added to resources</span>
          )}
          {!isPending && status === "rejected" && (
            <span>Rejected</span>
          )}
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
  html: string | null;
  text: string | null;
  pdfStoragePath: string | null;
  archiveId: string | null;
  originalUrl: string;
  title: string;
  projectId: string;
  error: string | null;
  embedBlocked?: boolean;
  onOpenOriginal?: () => void;
  onRetry: () => void;
}

function ArchivedView({
  isLoading,
  html,
  text,
  pdfStoragePath,
  archiveId,
  originalUrl,
  title,
  projectId,
  error,
  embedBlocked = false,
  onOpenOriginal,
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
        {embedBlocked ? (
          <>
            <p className="text-sm font-medium text-foreground">
              This site can&apos;t be previewed here
            </p>
            <p className="text-xs text-muted-foreground max-w-sm">{error}</p>
            {onOpenOriginal && (
              <Button size="sm" className="gap-1.5" onClick={onOpenOriginal}>
                <ExternalLink className="h-3.5 w-3.5" />
                Open in new tab
              </Button>
            )}
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground max-w-sm">{error}</p>
            <Button size="sm" variant="outline" onClick={onRetry}>
              Try again
            </Button>
          </>
        )}
      </div>
    );
  }

  // PDFs win over HTML/text — same react-pdf viewer the Resources tab uses,
  // giving us inline rendering, text selection, and highlight support.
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

  if (html) {
    return (
      <iframe
        srcDoc={html}
        title="Archived preview"
        sandbox="allow-popups"
        className="w-full h-full border-0 bg-background"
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

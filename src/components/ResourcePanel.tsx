import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ExternalLink, Loader2, ShieldAlert, X } from "lucide-react";

import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  useResourcePanel,
  type ResourcePanelResource,
} from "@/contexts/ResourcePanelContext";
import { BillTextPanel } from "@/components/feed/BillTextPanel";
import { DEFAULT_LEGISLATIVE_CYCLE, billTextDocuments } from "@/data/bills";
import { useBillDetail } from "@/hooks/useBillDetail";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  extractBillIdFromUrl,
  extractDocIdFromUrl,
  hostnameFromUrl,
  isExternalHttpUrl,
  isLikelyPdfUrl,
  isSameOriginUrl,
} from "@/utils/resourceUrl";

/** Slide-over for linked resources. External URLs use archive-url snapshots (live iframes are usually blocked). */
export function ResourcePanel() {
  const {
    isOpen,
    resource,
    closeResource,
    getSessionState,
    setSessionState,
  } = useResourcePanel();

  const handleOpenChange = (open: boolean) => {
    if (!open) closeResource();
  };

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetContent
        side="right"
        overlayClassName="bg-black/40"
        className={cn(
          "flex h-full w-[92vw] flex-col gap-0 p-0 sm:max-w-[540px] md:max-w-[600px]",
          "[&>button]:hidden"
        )}
        aria-describedby={undefined}
      >
        <SheetTitle className="sr-only">
          {resource?.title || "Resource preview"}
        </SheetTitle>
        <SheetDescription className="sr-only">
          In-app preview of the linked resource. Press Escape or click outside to close.
        </SheetDescription>

        {resource && (
          <ResourcePanelBody
            resource={resource}
            onClose={closeResource}
            getSessionState={getSessionState}
            setSessionState={setSessionState}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function appPath(url: string): string {
  try {
    const parsed = new URL(url, window.location.origin);
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

/** Bill Tracker links stay in the app and show the stored bill text. */
function BillTextPreview({ billId }: { billId: string }) {
  const { data, isLoading, error } = useBillDetail(billId);
  const documents = useMemo(
    () => billTextDocuments(data?.documents ?? [], data?.analyses ?? []),
    [data?.documents, data?.analyses]
  );

  if (isLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3 p-6 text-sm">
        <p className="text-destructive">Could not load this bill.</p>
        <Link to={appPath(`/feed?bill_id=${billId}`)} className="text-shakespeare-600 hover:underline">
          Open in Bill Tracker
        </Link>
      </div>
    );
  }

  return (
    <div className="p-4">
      <BillTextPanel
        documents={documents}
        fullTextUrl={data?.raw.full_text_url}
        isCurrentSession={data?.bill.legislativeCycle === DEFAULT_LEGISLATIVE_CYCLE}
      />
    </div>
  );
}

function InAppLink({ url }: { url: string }) {
  return (
    <div className="space-y-3 p-6 text-sm">
      <p className="text-muted-foreground">This link is a page in JACK.</p>
      <Link to={appPath(url)} className="text-shakespeare-600 hover:underline">
        Open this page
      </Link>
    </div>
  );
}

interface ResourcePanelBodyProps {
  resource: ResourcePanelResource;
  onClose: () => void;
  getSessionState: ReturnType<typeof useResourcePanel>["getSessionState"];
  setSessionState: ReturnType<typeof useResourcePanel>["setSessionState"];
}

function ResourcePanelBody({
  resource,
  onClose,
  getSessionState,
  setSessionState,
}: ResourcePanelBodyProps) {
  const { url, title } = resource;
  const docInfo = extractDocIdFromUrl(url);
  const billId = extractBillIdFromUrl(url);
  const sameOrigin = isSameOriginUrl(url);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Restore scroll when reopening the same URL in this session.
  useEffect(() => {
    const cached = getSessionState(url);
    const node = scrollRef.current;
    if (!node || !cached) return;
    requestAnimationFrame(() => {
      node.scrollTop = cached.scrollTop;
    });
  }, [url, getSessionState]);

  const handleScroll = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return;
    setSessionState(url, { scrollTop: node.scrollTop });
  }, [url, setSessionState]);

  const openInNewTab = () => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{title}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {isExternalHttpUrl(url) ? hostnameFromUrl(url) : url}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 shrink-0 gap-1.5 text-xs text-muted-foreground"
          onClick={openInNewTab}
          aria-label="Open resource in new tab"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Open in new tab</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-8 shrink-0 p-0 text-muted-foreground"
          onClick={onClose}
          aria-label="Close resource panel"
        >
          <X className="h-4 w-4" />
        </Button>
      </header>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {docInfo ? (
          <div className="h-full min-h-[50vh]">
            <DocumentViewerPanel docId={docInfo.docId} hideSaveAction />
          </div>
        ) : billId ? (
          <BillTextPreview billId={billId} />
        ) : isExternalHttpUrl(url) && !sameOrigin ? (
          <ExternalResourcePreview
            key={url}
            url={url}
            title={title}
            getSessionState={getSessionState}
            setSessionState={setSessionState}
            onOpenOriginal={openInNewTab}
          />
        ) : sameOrigin ? (
          <InAppLink url={url} />
        ) : (
          <UnsupportedPreview url={url} onOpenOriginal={openInNewTab} />
        )}
      </div>
    </div>
  );
}

interface ExternalResourcePreviewProps {
  url: string;
  title: string;
  getSessionState: ReturnType<typeof useResourcePanel>["getSessionState"];
  setSessionState: ReturnType<typeof useResourcePanel>["setSessionState"];
  onOpenOriginal: () => void;
}

function ExternalResourcePreview({
  url,
  title,
  getSessionState,
  setSessionState,
  onOpenOriginal,
}: ExternalResourcePreviewProps) {
  const cached = getSessionState(url);
  const [archiveId, setArchiveId] = useState<string | null>(
    cached?.archiveId ?? null
  );
  const [archivePdfPath, setArchivePdfPath] = useState<string | null>(
    cached?.archivePdfPath ?? null
  );
  const [archiveText, setArchiveText] = useState<string | null>(
    cached?.archiveText ?? null
  );
  const [snapshotUnavailable, setSnapshotUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const resolveRequestedRef = useRef(false);

  useEffect(() => {
    const next = getSessionState(url);
    setArchiveId(next?.archiveId ?? null);
    setArchivePdfPath(next?.archivePdfPath ?? null);
    setArchiveText(next?.archiveText ?? null);
    setSnapshotUnavailable(false);
    setError(null);
    setIsResolving(false);
    resolveRequestedRef.current = false;
  }, [url, getSessionState]);

  useEffect(() => {
    // Reuse fully-hydrated session cache; otherwise archive once per open.
    if (archivePdfPath || archiveText) return;
    if (resolveRequestedRef.current) return;
    resolveRequestedRef.current = true;

    const cachedArchiveId = getSessionState(url)?.archiveId ?? null;
    let cancelled = false;
    (async () => {
      setIsResolving(true);
      setError(null);
      try {
        let resolvedId = cachedArchiveId;
        if (!resolvedId) {
          const { data, error: archiveError } = await supabase.functions.invoke(
            "archive-url",
            {
              body: { url, title: title || undefined },
            }
          );
          if (cancelled) return;
          if (archiveError || !data?.archiveId) {
            throw new Error(
              archiveError?.message ||
                "Could not create a preview snapshot for this URL."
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
        const pdfPath =
          typeof parsed.pdfStoragePath === "string" && parsed.pdfStoragePath.trim()
            ? parsed.pdfStoragePath
            : null;
        const text =
          typeof parsed.textContent === "string" && parsed.textContent.trim()
            ? parsed.textContent
            : null;

        setArchivePdfPath(pdfPath);
        setArchiveText(text);
        setSessionState(url, {
          archiveId: resolvedId,
          archivePdfPath: pdfPath,
          archiveText: text,
        });
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load resource preview."
        );
      } finally {
        if (!cancelled) setIsResolving(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // archiveId intentionally omitted — setting it mid-fetch must not re-run this effect.
  }, [url, title, archivePdfPath, archiveText, getSessionState, setSessionState]);

  const handleRetry = () => {
    resolveRequestedRef.current = false;
    setArchiveId(null);
    setArchivePdfPath(null);
    setArchiveText(null);
    setSnapshotUnavailable(false);
    setError(null);
    setSessionState(url, {
      archiveId: null,
      archivePdfPath: null,
      archiveText: null,
    });
  };

  if (isResolving) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-xs">Capturing a snapshot for preview…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
        <p className="max-w-sm text-sm text-muted-foreground">{error}</p>
        {isLikelyPdfUrl(url) && (
          <p className="max-w-sm text-xs text-muted-foreground">
            Direct PDF embeds are often blocked in-app. Use Open in new tab to view the file.
          </p>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={handleRetry}>
            Try again
          </Button>
          <Button size="sm" onClick={onOpenOriginal}>
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            Open in new tab
          </Button>
        </div>
      </div>
    );
  }

  if (archivePdfPath && archiveId) {
    return (
      <div className="h-full min-h-[50vh]">
        <ArchivePdfViewerPanel
          archiveId={archiveId}
          pdfStoragePath={archivePdfPath}
          title={title}
          originalUrl={url}
          onLoadError={handleRetry}
        />
      </div>
    );
  }

  if (archiveId && !snapshotUnavailable) {
    return (
      <div className="h-full min-h-[50vh]">
        <IframeArchivedView
          archiveId={archiveId}
          onSnapshotUnavailable={() => setSnapshotUnavailable(true)}
        />
      </div>
    );
  }

  if (archiveText) {
    return (
      <div className="px-6 py-4">
        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground">
          {archiveText}
        </pre>
      </div>
    );
  }

  return (
    <UnsupportedPreview url={url} onOpenOriginal={onOpenOriginal} />
  );
}

function UnsupportedPreview({
  url,
  onOpenOriginal,
}: {
  url: string;
  onOpenOriginal: () => void;
}) {
  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center">
      <ShieldAlert className="h-6 w-6 text-muted-foreground" />
      <p className="max-w-sm text-sm text-muted-foreground">
        This resource cannot be previewed in-app. Open it in a new tab instead.
      </p>
      <p className="max-w-sm truncate text-xs text-muted-foreground">{url}</p>
      <Button size="sm" onClick={onOpenOriginal}>
        <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
        Open in new tab
      </Button>
    </div>
  );
}

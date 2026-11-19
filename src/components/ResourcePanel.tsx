import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Camera, ExternalLink, Globe, Loader2, ShieldAlert, X } from "lucide-react";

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
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import {
  extractBillIdFromUrl,
  extractDocIdFromUrl,
  hostnameFromUrl,
  isExternalHttpUrl,
  isLikelyPdfUrl,
  isSameOriginUrl,
  sameUrlVariants,
} from "@/utils/resourceUrl";

/**
 * Slide-over for linked resources. External URLs show an archive-url snapshot
 * (live iframes are usually blocked), taken only when the user asks (PIP-965).
 */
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

/** A saved snapshot's viewable parts, read from its JSON manifest in Storage. */
async function readSnapshot(archiveId: string) {
  const { data: record, error: recordError } = await supabase
    .from("url_archives")
    .select("storage_path")
    .eq("id", archiveId)
    .single();
  if (recordError || !record?.storage_path) {
    throw new Error(recordError?.message || "Archive metadata missing.");
  }
  const { data: file, error: fileError } = await supabase.storage
    .from("archives")
    .download(record.storage_path);
  if (fileError || !file) {
    throw new Error(fileError?.message || "Could not download archive.");
  }
  const parsed = JSON.parse(await file.text());
  return {
    pdfPath:
      typeof parsed.pdfStoragePath === "string" && parsed.pdfStoragePath.trim()
        ? (parsed.pdfStoragePath as string)
        : null,
    text:
      typeof parsed.textContent === "string" && parsed.textContent.trim()
        ? (parsed.textContent as string)
        : null,
  };
}

/** The user's latest snapshot of this URL (either trailing-slash spelling), if they took one before. */
async function findEarlierSnapshot(userId: string, url: string) {
  const { data } = await supabase
    .from("url_archives")
    .select("id, archived_at")
    .eq("user_id", userId)
    .in("original_url", sameUrlVariants(url))
    .order("archived_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? { id: data.id as string, archivedAt: (data.archived_at as string | null) ?? null } : null;
}

type PreviewStatus = "checking" | "choose" | "capturing" | "ready" | "error";

/**
 * An external page opens at once (PIP-965). It is never captured on open:
 * a snapshot the user already took of this URL is shown straight away, and
 * otherwise they choose to open the page in a new tab or to take a snapshot
 * here, which renders the page on the server and can take up to a minute.
 */
function ExternalResourcePreview({
  url,
  title,
  getSessionState,
  setSessionState,
  onOpenOriginal,
}: ExternalResourcePreviewProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [status, setStatus] = useState<PreviewStatus>("checking");
  const [archiveId, setArchiveId] = useState<string | null>(null);
  const [archivedAt, setArchivedAt] = useState<string | null>(null);
  const [archivePdfPath, setArchivePdfPath] = useState<string | null>(null);
  const [archiveText, setArchiveText] = useState<string | null>(null);
  const [snapshotUnavailable, setSnapshotUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped on every new load or capture, so a late answer from an earlier one is ignored.
  const requestRef = useRef(0);

  const showSnapshot = useCallback(
    async (id: string, takenAt: string | null, request: number) => {
      const { pdfPath, text } = await readSnapshot(id);
      if (request !== requestRef.current) return;
      setArchiveId(id);
      setArchivedAt(takenAt);
      setArchivePdfPath(pdfPath);
      setArchiveText(text);
      setSnapshotUnavailable(false);
      setStatus("ready");
      setSessionState(url, {
        archiveId: id,
        archivedAt: takenAt,
        archivePdfPath: pdfPath,
        archiveText: text,
      });
    },
    [url, setSessionState]
  );

  // On open: the snapshot already shown in this session, else the user's
  // earlier snapshot of this URL, else the choice. Nothing is captured here.
  useEffect(() => {
    const request = ++requestRef.current;
    const cached = getSessionState(url);
    setArchiveId(null);
    setArchivedAt(null);
    setArchivePdfPath(null);
    setArchiveText(null);
    setSnapshotUnavailable(false);
    setError(null);
    if (cached?.archiveId && (cached.archivePdfPath || cached.archiveText)) {
      setArchiveId(cached.archiveId);
      setArchivedAt(cached.archivedAt);
      setArchivePdfPath(cached.archivePdfPath);
      setArchiveText(cached.archiveText);
      setStatus("ready");
      return;
    }
    setStatus("checking");
    (async () => {
      try {
        const earlier = cached?.archiveId
          ? { id: cached.archiveId, archivedAt: cached.archivedAt }
          : userId
            ? await findEarlierSnapshot(userId, url)
            : null;
        if (request !== requestRef.current) return;
        if (!earlier) {
          setStatus("choose");
          return;
        }
        await showSnapshot(earlier.id, earlier.archivedAt, request);
      } catch {
        // An earlier snapshot that cannot be read is no reason to block the
        // page: offer the same choice as for a page never captured.
        if (request === requestRef.current) setStatus("choose");
      }
    })();
  }, [url, userId, getSessionState, showSnapshot]);

  const captureSnapshot = useCallback(async () => {
    const request = ++requestRef.current;
    setStatus("capturing");
    setError(null);
    try {
      const { data, error: archiveError } = await supabase.functions.invoke("archive-url", {
        body: { url, title: title || undefined },
      });
      if (request !== requestRef.current) return;
      if (archiveError || !data?.archiveId) {
        throw new Error(archiveError?.message || "Could not create a preview snapshot for this URL.");
      }
      await showSnapshot(
        data.archiveId as string,
        typeof data.archivedAt === "string" ? data.archivedAt : new Date().toISOString(),
        request
      );
    } catch (err) {
      if (request !== requestRef.current) return;
      setError(err instanceof Error ? err.message : "Failed to load resource preview.");
      setStatus("error");
    }
  }, [url, title, showSnapshot]);

  // A saved snapshot that fails to display: say so, and let the user take a new one.
  const handleSnapshotLoadError = useCallback(() => {
    requestRef.current++;
    setSessionState(url, { archiveId: null, archivedAt: null, archivePdfPath: null, archiveText: null });
    setError("The saved snapshot could not be shown.");
    setStatus("error");
  }, [url, setSessionState]);

  if (status === "checking") {
    return (
      <div className="flex h-full min-h-[240px] items-center justify-center text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" aria-label="Opening" />
      </div>
    );
  }

  if (status === "capturing") {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 px-6 text-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-xs">Taking a snapshot of this page… This can take up to a minute.</span>
        <Button size="sm" variant="link" className="h-auto p-0 text-xs" onClick={onOpenOriginal}>
          Open in new tab instead
        </Button>
      </div>
    );
  }

  if (status === "choose") {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center">
        <Globe className="h-6 w-6 text-muted-foreground" />
        <p className="max-w-sm text-sm text-foreground">
          This page is on {hostnameFromUrl(url) || "another site"}.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" onClick={onOpenOriginal}>
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            Open in new tab
          </Button>
          <Button size="sm" variant="outline" onClick={captureSnapshot}>
            <Camera className="mr-1.5 h-3.5 w-3.5" />
            Preview here
          </Button>
        </div>
        <p className="max-w-sm text-xs text-muted-foreground">
          Preview here saves a snapshot of the page to read in JACK. It can take up to a minute.
        </p>
      </div>
    );
  }

  if (status === "error") {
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
          <Button size="sm" variant="outline" onClick={captureSnapshot}>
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

  const snapshotBar = (
    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span className="truncate">
        Saved snapshot{archivedAt ? ` from ${formatSnapshotDate(archivedAt)}` : ""}, not the live page.
      </span>
      <Button size="sm" variant="link" className="h-auto shrink-0 p-0 text-[11px]" onClick={captureSnapshot}>
        Take a new snapshot
      </Button>
    </div>
  );

  if (archivePdfPath && archiveId) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col">
        {snapshotBar}
        <div className="min-h-0 flex-1">
          <ArchivePdfViewerPanel
            archiveId={archiveId}
            pdfStoragePath={archivePdfPath}
            title={title}
            originalUrl={url}
            onLoadError={handleSnapshotLoadError}
          />
        </div>
      </div>
    );
  }

  if (archiveId && !snapshotUnavailable) {
    return (
      <div className="flex h-full min-h-[50vh] flex-col">
        {snapshotBar}
        <div className="min-h-0 flex-1">
          <IframeArchivedView
            archiveId={archiveId}
            onSnapshotUnavailable={() => setSnapshotUnavailable(true)}
          />
        </div>
      </div>
    );
  }

  if (archiveText) {
    return (
      <div>
        {snapshotBar}
        <div className="px-6 py-4">
          <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground">
            {archiveText}
          </pre>
        </div>
      </div>
    );
  }

  return (
    <UnsupportedPreview url={url} onOpenOriginal={onOpenOriginal} />
  );
}

function formatSnapshotDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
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

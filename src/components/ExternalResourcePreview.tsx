import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, Globe, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import type { useResourcePanel } from "@/contexts/ResourcePanelContext";
import { supabase } from "@/integrations/supabase/client";
import { hostnameFromUrl, isLikelyPdfUrl, sameUrlVariants } from "@/utils/resourceUrl";

interface Snapshot {
  archiveId: string;
  archivedAt: string | null;
  pdfPath: string | null;
  text: string | null;
}

/**
 * A saved snapshot's viewable parts, read from its JSON manifest in Storage.
 * Null when it holds nothing to show (no HTML, PDF or text), so it is treated
 * as no snapshot at all.
 */
async function readSnapshot(
  archiveId: string,
  archivedAt: string | null,
  storagePath?: string | null
): Promise<Snapshot | null> {
  let path = storagePath ?? null;
  if (!path) {
    const { data: record, error: recordError } = await supabase
      .from("url_archives")
      .select("storage_path")
      .eq("id", archiveId)
      .single();
    if (recordError || !record?.storage_path) {
      throw new Error(recordError?.message || "Archive metadata missing.");
    }
    path = record.storage_path as string;
  }
  const { data: file, error: fileError } = await supabase.storage.from("archives").download(path);
  if (fileError || !file) {
    throw new Error(fileError?.message || "Could not download archive.");
  }
  const parsed = JSON.parse(await file.text());
  const present = (value: unknown) => (typeof value === "string" && value.trim() ? value : null);
  const pdfPath = present(parsed.pdfStoragePath);
  const text = present(parsed.textContent);
  if (!pdfPath && !text && !present(parsed.htmlStoragePath)) return null;
  return { archiveId, archivedAt, pdfPath, text };
}

/** Earlier snapshots read before giving up: a few, newest first. */
const EARLIER_SNAPSHOTS_TRIED = 5;

/**
 * The user's newest snapshot of this URL (any trailing-slash spelling) that
 * has something to show. A newer one that is empty or unreadable (a capture
 * that failed still leaves a row) falls back to the one before it.
 */
async function findEarlierSnapshot(userId: string, url: string): Promise<Snapshot | null> {
  const { data, error } = await supabase
    .from("url_archives")
    .select("id, archived_at, storage_path")
    .eq("user_id", userId)
    .in("original_url", sameUrlVariants(url))
    .order("archived_at", { ascending: false })
    .limit(EARLIER_SNAPSHOTS_TRIED);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    try {
      const found = await readSnapshot(
        row.id as string,
        (row.archived_at as string | null) ?? null,
        row.storage_path as string | null
      );
      if (found) return found;
    } catch (err) {
      console.warn("Skipping an earlier snapshot that could not be read", err);
    }
  }
  return null;
}

/**
 * Captures still running, by URL. Closing the panel does not stop one on the
 * server, so reopening the URL waits for it instead of starting a second.
 */
const pendingCaptures = new Map<string, Promise<Snapshot | null>>();

/** A capture running for this page under any trailing-slash spelling of its URL. */
function pendingCaptureFor(url: string): Promise<Snapshot | null> | undefined {
  for (const variant of sameUrlVariants(url)) {
    const pending = pendingCaptures.get(variant);
    if (pending) return pending;
  }
  return undefined;
}

function captureOnce(url: string, title: string): Promise<Snapshot | null> {
  const pending = pendingCaptureFor(url);
  if (pending) return pending;
  const capture = (async () => {
    const { data, error } = await supabase.functions.invoke("archive-url", {
      body: { url, title: title || undefined },
    });
    if (error || !data?.archiveId) {
      throw new Error(error?.message || "Could not create a preview snapshot for this URL.");
    }
    const takenAt = typeof data.archivedAt === "string" ? data.archivedAt : new Date().toISOString();
    return readSnapshot(data.archiveId as string, takenAt);
  })().finally(() => pendingCaptures.delete(url));
  pendingCaptures.set(url, capture);
  return capture;
}

function formatSnapshotDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type PreviewStatus = "checking" | "choose" | "capturing" | "ready" | "error";

interface ExternalResourcePreviewProps {
  url: string;
  title: string;
  getSessionState: ReturnType<typeof useResourcePanel>["getSessionState"];
  setSessionState: ReturnType<typeof useResourcePanel>["setSessionState"];
  onOpenOriginal: () => void;
}

/**
 * An external page in the resource panel opens at once (PIP-965). It is never
 * captured on open: a snapshot the user already took of this URL is shown
 * straight away, and otherwise they choose to open the page in a new tab or
 * to take a snapshot here, which renders the page on the server and can take
 * up to a minute. Mounted with `key={url}`, so each URL starts fresh.
 */
export function ExternalResourcePreview({
  url,
  title,
  getSessionState,
  setSessionState,
  onOpenOriginal,
}: ExternalResourcePreviewProps) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  // A snapshot already shown in this session needs no lookup.
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => {
    const cached = getSessionState(url);
    return cached?.archiveId && cached.archiveReady
      ? {
          archiveId: cached.archiveId,
          archivedAt: cached.archivedAt,
          pdfPath: cached.archivePdfPath,
          text: cached.archiveText,
        }
      : null;
  });
  const [status, setStatus] = useState<PreviewStatus>(() => (snapshot ? "ready" : "checking"));
  const [htmlUnavailable, setHtmlUnavailable] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped by every load or capture, so a late answer from an earlier one is ignored.
  const requestRef = useRef(0);

  const show = useCallback(
    (next: Snapshot) => {
      setSnapshot(next);
      setHtmlUnavailable(false);
      setStatus("ready");
      setSessionState(url, {
        archiveId: next.archiveId,
        archivedAt: next.archivedAt,
        archivePdfPath: next.pdfPath,
        archiveText: next.text,
        archiveReady: true,
      });
    },
    [url, setSessionState]
  );

  const runCapture = useCallback(
    (request: number, hadSnapshot: boolean) => {
      setStatus("capturing");
      setError(null);
      captureOnce(url, title)
        .then((next) => {
          if (request !== requestRef.current) return;
          if (!next) throw new Error("The page was captured, but there is nothing in it to show.");
          show(next);
        })
        .catch((err: unknown) => {
          if (request !== requestRef.current) return;
          const message = err instanceof Error ? err.message : "Failed to load resource preview.";
          if (hadSnapshot) {
            // The snapshot on screen still works: keep it, and say the new one failed.
            toast.error(`Could not take a new snapshot. ${message}`);
            setStatus("ready");
            return;
          }
          setError(message);
          setStatus("error");
        });
    },
    [url, title, show]
  );

  // On open: a capture already running for this URL, else the user's earlier
  // snapshot of it, else the choice. Nothing is captured here.
  useEffect(() => {
    if (snapshot) return;
    const request = ++requestRef.current;
    if (pendingCaptureFor(url)) {
      runCapture(request, false);
      return;
    }
    (async () => {
      try {
        const found = userId ? await findEarlierSnapshot(userId, url) : null;
        if (request !== requestRef.current) return;
        if (found) show(found);
        else setStatus("choose");
      } catch (err) {
        // A lookup that fails is no reason to block the page: offer the same
        // choice as for a page never captured.
        console.warn("Could not look up an earlier snapshot", err);
        if (request === requestRef.current) setStatus("choose");
      }
    })();
    // Runs once per mount (the parent keys this component by URL).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const captureSnapshot = useCallback(() => {
    runCapture(++requestRef.current, Boolean(snapshot));
  }, [runCapture, snapshot]);

  // A saved snapshot that fails to display: say so, and let the user take a new one.
  const handleSnapshotLoadError = useCallback(() => {
    requestRef.current++;
    setSnapshot(null);
    setSessionState(url, { archiveId: null, archivedAt: null, archivePdfPath: null, archiveText: null, archiveReady: false });
    setError("The saved snapshot could not be shown.");
    setStatus("error");
  }, [url, setSessionState]);

  // Stable, so the HTML viewer does not reload the snapshot on every render.
  const handleHtmlUnavailable = useCallback(() => setHtmlUnavailable(true), []);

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

  if (status === "error" || !snapshot) {
    return (
      <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 px-6 text-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
        <p className="max-w-sm text-sm text-muted-foreground">{error ?? "This page cannot be previewed in-app."}</p>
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
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
      <span className="truncate">
        Saved snapshot{snapshot.archivedAt ? ` from ${formatSnapshotDate(snapshot.archivedAt)}` : ""}, not the live page.
      </span>
      <Button size="sm" variant="link" className="h-auto shrink-0 p-0 text-[11px]" onClick={captureSnapshot}>
        Take a new snapshot
      </Button>
    </div>
  );

  let body;
  if (snapshot.pdfPath) {
    body = (
      <ArchivePdfViewerPanel
        archiveId={snapshot.archiveId}
        pdfStoragePath={snapshot.pdfPath}
        title={title}
        originalUrl={url}
        onLoadError={handleSnapshotLoadError}
      />
    );
  } else if (!htmlUnavailable) {
    // The HTML viewer's loading and error states fill their nearest
    // positioned parent, so that parent is this box, under the snapshot bar.
    body = <IframeArchivedView archiveId={snapshot.archiveId} onSnapshotUnavailable={handleHtmlUnavailable} />;
  } else if (snapshot.text) {
    body = (
      <div className="px-6 py-4">
        <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-relaxed text-foreground">
          {snapshot.text}
        </pre>
      </div>
    );
  } else {
    body = (
      <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
        <p className="max-w-sm text-sm text-muted-foreground">This snapshot has nothing to show. Take a new one above, or open the page in a new tab.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[50vh] flex-col">
      {snapshotBar}
      <div className="relative min-h-0 flex-1">{body}</div>
    </div>
  );
}

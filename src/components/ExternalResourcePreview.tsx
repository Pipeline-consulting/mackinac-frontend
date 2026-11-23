import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ExternalLink, Globe, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { ArchivePdfViewerPanel } from "@/components/projects/ArchivePdfViewerPanel";
import { IframeArchivedView } from "@/components/projects/IframeArchivedView";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import type { useResourcePanel } from "@/contexts/ResourcePanelContext";
import {
  capturedSince,
  captureOnce,
  clearSnapshotsFailed,
  findEarlierSnapshot,
  markSnapshotFailed,
  pendingCaptureFor,
  type Snapshot,
} from "@/lib/urlSnapshots";
import { hostnameFromUrl, isLikelyPdfUrl } from "@/utils/resourceUrl";

function formatSnapshotDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type PreviewStatus = "checking" | "choose" | "capturing" | "ready" | "error";

/** What failed: showing a saved snapshot, or taking a new one. They are retried differently. */
type PreviewError = { kind: "display" | "capture"; message: string };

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
  const [snapshot, setSnapshotState] = useState<Snapshot | null>(() => {
    const cached = getSessionState(url);
    return cached?.archiveId && cached.archiveReady
      ? {
          archiveId: cached.archiveId,
          archivedAt: cached.archivedAt,
          pdfPath: cached.archivePdfPath,
          htmlPath: cached.archiveHtmlPath,
          text: cached.archiveText,
        }
      : null;
  });
  // Read by callbacks and the open effect without re-running them.
  const snapshotRef = useRef(snapshot);
  const setSnapshot = useCallback((next: Snapshot | null) => {
    snapshotRef.current = next;
    setSnapshotState(next);
  }, []);
  const [status, setStatus] = useState<PreviewStatus>(() =>
    snapshot && !capturedSince(userId, url, snapshot) ? "ready" : "checking"
  );
  // A new snapshot is being taken while the current one stays on screen.
  const [refreshing, setRefreshing] = useState(false);
  // The snapshot's PDF or HTML did not load, so its text is shown instead.
  const [viewerUnavailable, setViewerUnavailable] = useState(false);
  const [error, setError] = useState<PreviewError | null>(null);
  // Snapshots this panel marked as failing to display, offered again on retry.
  const failedHereRef = useRef<Set<string>>(new Set());
  // Bumped by every load or capture, so a late answer from an earlier one is ignored.
  const requestRef = useRef(0);
  // A closed panel ignores its captures too: one that finishes after the panel
  // closed must not write into the session cache, which by then may belong to
  // another user. Reopening finds the finished snapshot by looking it up, also
  // over an older one in the session cache (`capturedSince`).
  useEffect(() => () => void requestRef.current++, []);

  const show = useCallback(
    (next: Snapshot) => {
      setSnapshot(next);
      setViewerUnavailable(false);
      setStatus("ready");
      setSessionState(url, {
        archiveId: next.archiveId,
        archivedAt: next.archivedAt,
        archivePdfPath: next.pdfPath,
        archiveHtmlPath: next.htmlPath,
        archiveText: next.text,
        archiveReady: true,
      });
    },
    [url, setSessionState, setSnapshot]
  );

  /**
   * Wait for a capture. With a snapshot on screen it stays there, with progress
   * in its bar, and a failure leaves it in place; otherwise the panel shows
   * the capture's progress and then the snapshot or the error. Only a capture
   * the user started here reports its failure over a snapshot: one joined on
   * reopen was not asked for in this panel.
   */
  const followCapture = useCallback(
    (capture: Promise<Snapshot | null>, startedHere: boolean) => {
      const request = ++requestRef.current;
      const hadSnapshot = Boolean(snapshotRef.current);
      setError(null);
      setRefreshing(hadSnapshot);
      if (!hadSnapshot) setStatus("capturing");
      capture
        .then((next) => {
          if (request !== requestRef.current) return;
          if (!next) throw new Error("The page was captured, but there is nothing in it to show.");
          setRefreshing(false);
          show(next);
        })
        .catch((err: unknown) => {
          if (request !== requestRef.current) return;
          const message = err instanceof Error ? err.message : "Failed to load resource preview.";
          setRefreshing(false);
          if (hadSnapshot) {
            if (startedHere) toast.error("Could not take a new snapshot", { description: message });
            return;
          }
          setError({ kind: "capture", message });
          setStatus("error");
        });
    },
    [show]
  );

  /** The user's earlier snapshot, or `onNone` when there is none to show. */
  const lookUp = useCallback(
    (onNone: () => void) => {
      const request = ++requestRef.current;
      // This replaces any capture being followed, so its progress goes too.
      setRefreshing(false);
      setStatus("checking");
      (async () => {
        try {
          const found = userId ? await findEarlierSnapshot(userId, url) : null;
          if (request !== requestRef.current) return;
          if (found) show(found);
          else onNone();
        } catch (err) {
          // A lookup that fails is no reason to block the page.
          console.warn("Could not look up an earlier snapshot", err);
          if (request === requestRef.current) onNone();
        }
      })();
    },
    [userId, url, show]
  );

  // On open (and once the user is known): a capture already running for this
  // URL, even over a snapshot from the session; else the snapshot from the
  // session, unless a newer one was captured since; else the user's earlier
  // snapshot; else the choice. Nothing is captured here.
  useEffect(() => {
    const pending = pendingCaptureFor(userId, url);
    if (pending) {
      followCapture(pending, false);
      return;
    }
    const shown = snapshotRef.current;
    if (shown && !capturedSince(userId, url, shown)) return;
    lookUp(() => setStatus(shown ? "ready" : "choose"));
  }, [userId, url, followCapture, lookUp]);

  // Captures are kept per user, so none starts before the user is known.
  const canCapture = userId !== null;

  const captureSnapshot = useCallback(() => {
    if (!userId) return;
    followCapture(captureOnce(userId, url, title), true);
  }, [followCapture, userId, url, title]);

  const showDisplayError = useCallback(() => {
    setError({ kind: "display", message: "The saved snapshot could not be shown." });
    setStatus("error");
  }, []);

  // A saved snapshot that fails to display: skip it from now on, and follow a
  // new snapshot being taken if there is one, else show the snapshot before
  // it, else say so.
  const handleSnapshotLoadError = useCallback(() => {
    const failed = snapshotRef.current;
    if (failed) {
      markSnapshotFailed(failed.archiveId);
      failedHereRef.current.add(failed.archiveId);
    }
    setSnapshot(null);
    setSessionState(url, {
      archiveId: null,
      archivedAt: null,
      archivePdfPath: null,
      archiveHtmlPath: null,
      archiveText: null,
      archiveReady: false,
    });
    const pending = pendingCaptureFor(userId, url);
    if (pending) followCapture(pending, true);
    else lookUp(showDisplayError);
  }, [url, userId, setSessionState, setSnapshot, followCapture, lookUp, showDisplayError]);

  // The PDF or HTML did not download: show the snapshot's text if it has some,
  // else handle it like any snapshot that fails to display. Stable, so the
  // viewer does not reload on every render.
  const handleViewerLoadError = useCallback(() => {
    if (snapshotRef.current?.text) setViewerUnavailable(true);
    else handleSnapshotLoadError();
  }, [handleSnapshotLoadError]);

  // Show the saved snapshots again, a failure from a brief network blip
  // included, before falling back to taking a new one.
  const retryDisplay = useCallback(() => {
    clearSnapshotsFailed(failedHereRef.current);
    failedHereRef.current.clear();
    lookUp(showDisplayError);
  }, [lookUp, showDisplayError]);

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
          <Button size="sm" variant="outline" onClick={captureSnapshot} disabled={!canCapture}>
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
        <p className="max-w-sm text-sm text-muted-foreground">{error?.message ?? "This page cannot be previewed in-app."}</p>
        {isLikelyPdfUrl(url) && (
          <p className="max-w-sm text-xs text-muted-foreground">
            Direct PDF embeds are often blocked in-app. Use Open in new tab to view the file.
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          {error?.kind === "display" ? (
            <>
              <Button size="sm" variant="outline" onClick={retryDisplay}>
                Try again
              </Button>
              <Button size="sm" variant="outline" onClick={captureSnapshot} disabled={!canCapture}>
                <Camera className="mr-1.5 h-3.5 w-3.5" />
                Take a new snapshot
              </Button>
            </>
          ) : (
            <Button size="sm" variant="outline" onClick={captureSnapshot} disabled={!canCapture}>
              Try again
            </Button>
          )}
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
      {refreshing ? (
        <span className="flex shrink-0 items-center gap-1" role="status">
          <Loader2 className="h-3 w-3 animate-spin" />
          Taking a new snapshot…
        </span>
      ) : (
        <Button
          size="sm"
          variant="link"
          className="h-auto shrink-0 p-0 text-[11px]"
          onClick={captureSnapshot}
          disabled={!canCapture}
        >
          Take a new snapshot
        </Button>
      )}
    </div>
  );

  let body;
  if (snapshot.pdfPath && !viewerUnavailable) {
    body = (
      <ArchivePdfViewerPanel
        archiveId={snapshot.archiveId}
        pdfStoragePath={snapshot.pdfPath}
        title={title}
        originalUrl={url}
        onLoadError={handleViewerLoadError}
      />
    );
  } else if (snapshot.htmlPath && !viewerUnavailable) {
    // The HTML viewer's loading and error states fill their nearest
    // positioned parent, so that parent is this box, under the snapshot bar.
    body = (
      <IframeArchivedView
        archiveId={snapshot.archiveId}
        htmlStoragePath={snapshot.htmlPath}
        onLoadError={handleViewerLoadError}
      />
    );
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

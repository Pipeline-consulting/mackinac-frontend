import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, ShieldAlert } from "lucide-react";
import { LinkActionMenu, type LinkActionTarget } from "@/components/LinkActionMenu";
import { ZoomControls } from "@/components/ZoomControls";
import { useLinkActionsProject } from "@/contexts/LinkActionsContext";

import { supabase } from "@/integrations/supabase/client";
import {
  useHighlights,
  type Highlight,
} from "@/contexts/HighlightsContext";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { DocumentSearch } from "@/components/DocumentSearch";
import { useDocumentTextSearch } from "@/hooks/useDocumentTextSearch";
import { useInDocumentSearchShortcut } from "@/hooks/useInDocumentSearchShortcut";
import {
  applyIframeSearchHighlight,
  clearIframeSearchMarks,
  scrollToIframeSearchMatch,
} from "@/utils/iframeSearchHighlight";
import {
  prepareSnapshotHtml,
  releaseSnapshotLocks,
  safeRemoveEventListener,
} from "@/utils/iframeSnapshotUtils";
import { fragmentId, linkTitle } from "@/utils/linkActions";
import { openLink } from "@/utils/openLink";

const HIGHLIGHT_ATTR = "data-mc-highlight-id";

const SCRIPT_LINK = /^\s*javascript:/i;

/** A link to an address: not a jump within the page ("#notes") and not a script. */
function isAddressLink(rawHref: string | null): rawHref is string {
  return !!rawHref && !rawHref.startsWith("#") && !SCRIPT_LINK.test(rawHref);
}

const HIGHLIGHT_COLOR_VALUES: Record<Highlight["color"], string> = {
  green: "rgb(167, 243, 208)",
  blue: "rgb(191, 219, 254)",
  red: "rgb(254, 202, 202)",
  purple: "rgb(221, 214, 254)",
  yellow: "rgb(254, 240, 138)",
};

interface IframeArchivedViewProps {
  archiveId: string;
  defaultProjectId?: string;
  /** Invoked when no rendered HTML snapshot is available so the parent can fall
   *  back to a different view (e.g. the readable text view). */
  onSnapshotUnavailable?: () => void;
  /** The snapshot's HTML file, when the parent already read the manifest:
   *  skips looking up the archive row and manifest again (PIP-965). */
  htmlStoragePath?: string;
  /** Invoked when the snapshot cannot be loaded (a download failed), so the
   *  parent can fall back; the viewer still shows its own error meanwhile. */
  onLoadError?: (message: string) => void;
}

/**
 * Renders an archived web page snapshot inside a same-origin iframe (`srcDoc`)
 * and bridges text selection to the existing `TextSelectionTooltip` /
 * `HighlightDrawer` / `HighlightsContext` pipeline.
 *
 * The iframe is sandboxed with `allow-same-origin` (no scripts) so:
 *   - The parent can read/mutate the iframe DOM (highlight `<mark>` injection).
 *   - The archived page's own scripts can't run and interfere with selections.
 */
export function IframeArchivedView({
  archiveId,
  defaultProjectId,
  onSnapshotUnavailable,
  htmlStoragePath,
  onLoadError,
}: IframeArchivedViewProps) {
  const { getHighlightsForDocument } = useHighlights();
  const documentHighlights = getHighlightsForDocument(archiveId);
  // Stable reference for effects: highlights array identity changes on every
  // render of the context provider, but we only want to re-apply when the
  // actual highlight set changes.
  const highlightsKey = useMemo(
    () =>
      documentHighlights
        .map((h) => `${h.id}:${h.color}:${h.text.length}`)
        .join("|"),
    [documentHighlights],
  );

  const [snapshotHtml, setSnapshotHtml] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [iframeReady, setIframeReady] = useState(false);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const {
    searchQuery,
    matchCount,
    currentMatchIndex,
    setSearchQuery,
    setMatchCount,
    clear: clearSearch,
    next: nextMatch,
    previous: previousMatch,
  } = useDocumentTextSearch();

  useInDocumentSearchShortcut(viewerContainerRef, searchInputRef);

  const [selectedText, setSelectedText] = useState("");
  const [tooltipPosition, setTooltipPosition] =
    useState<{ x: number; y: number; yBottom?: number } | null>(null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [textToHighlight, setTextToHighlight] = useState("");
  const [editingHighlightId, setEditingHighlightId] =
    useState<string | null>(null);

  // The menu of a clicked link: "Open in new tab" and, in a project, "Save to project" (PIP-522).
  // The project a link is saved to: the same one the other viewers' links use.
  const linkActionsProject = useLinkActionsProject();
  const [linkTooltip, setLinkTooltip] = useState<LinkActionTarget | null>(null);
  const closeLinkMenu = useCallback(() => setLinkTooltip(null), []);
  const [zoom, setZoom] = useState(1.0);

  // ────────────────────────────────────────────────────────────────────────
  // Load the archived HTML snapshot from Supabase storage.
  // ────────────────────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(null);
    setSnapshotHtml(null);
    setIframeReady(false);
    setLinkTooltip(null);

    (async () => {
      try {
        let htmlPath: string | undefined = htmlStoragePath;
        if (!htmlPath) {
          const { data: record, error: recordError } = await supabase
            .from("url_archives")
            .select("storage_path")
            .eq("id", archiveId)
            .single();
          if (cancelled) return;
          if (recordError || !record?.storage_path) {
            throw new Error(recordError?.message || "Archive metadata missing.");
          }

          const { data: jsonFile, error: jsonError } = await supabase.storage
            .from("archives")
            .download(record.storage_path);
          if (cancelled) return;
          if (jsonError || !jsonFile) {
            throw new Error(
              jsonError?.message || "Could not download archive metadata.",
            );
          }

          const parsed = JSON.parse(await jsonFile.text());
          htmlPath = parsed.htmlStoragePath;
          if (!htmlPath) {
            onSnapshotUnavailable?.();
            throw new Error(
              "No saved snapshot is available for this resource yet.",
            );
          }
        }

        const { data: htmlFile, error: htmlError } = await supabase.storage
          .from("archives")
          .download(htmlPath);
        if (cancelled) return;
        if (htmlError || !htmlFile) {
          throw new Error(
            htmlError?.message || "Could not download saved snapshot.",
          );
        }

        setSnapshotHtml(prepareSnapshotHtml(await htmlFile.text()));
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Failed to load saved snapshot.";
        setError(message);
        onLoadError?.(message);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [archiveId, htmlStoragePath, onSnapshotUnavailable, onLoadError]);

  // ────────────────────────────────────────────────────────────────────────
  // Re-apply persisted highlights into the iframe DOM whenever the highlight
  // set or iframe document changes.
  // ────────────────────────────────────────────────────────────────────────
  const applyHighlightsToDoc = useCallback(
    (doc: Document) => {
      // Strip any existing highlight wrappers so we can re-apply cleanly. This
      // is what allows colour/text edits and deletions to take effect.
      doc.querySelectorAll(`[${HIGHLIGHT_ATTR}]`).forEach((el) => {
        const parent = el.parentNode;
        if (!parent) return;
        while (el.firstChild) parent.insertBefore(el.firstChild, el);
        parent.removeChild(el);
      });
      doc.body?.normalize();

      documentHighlights.forEach((h) => {
        const target = h.text.replace(/\s+/g, " ").trim();
        if (!target) return;

        const walker = doc.createTreeWalker(
          doc.body,
          NodeFilter.SHOW_TEXT,
          null,
        );
        let node: Text | null;
        while ((node = walker.nextNode() as Text | null)) {
          const normalized = (node.textContent ?? "").replace(/\s+/g, " ");
          const idx = normalized.indexOf(target);
          if (idx === -1) continue;
          try {
            const range = doc.createRange();
            range.setStart(node, idx);
            range.setEnd(
              node,
              Math.min(idx + target.length, node.textContent?.length ?? 0),
            );
            const mark = doc.createElement("mark");
            mark.setAttribute(HIGHLIGHT_ATTR, h.id);
            mark.style.backgroundColor = HIGHLIGHT_COLOR_VALUES[h.color];
            mark.style.padding = "0.1em 0.2em";
            mark.style.borderRadius = "0.2em";
            mark.style.cursor = "pointer";
            range.surroundContents(mark);
          } catch {
            // surroundContents throws when the range partially covers a
            // non-text node — give up on this match silently.
          }
          break; // only highlight the first occurrence per saved highlight
        }
      });
    },
    [documentHighlights],
  );

  const applySearchToDoc = useCallback(
    (doc: Document) => {
      const count = applyIframeSearchHighlight(
        doc,
        searchQuery,
        currentMatchIndex
      );
      setMatchCount(count);
      if (searchQuery && currentMatchIndex >= 0) {
        requestAnimationFrame(() =>
          scrollToIframeSearchMatch(doc, currentMatchIndex)
        );
      }
    },
    [searchQuery, currentMatchIndex, setMatchCount]
  );

  // ────────────────────────────────────────────────────────────────────────
  // Iframe event bridges: forward selection / clicks to the parent UI.
  // ────────────────────────────────────────────────────────────────────────
  const handleIframeMouseUp = useCallback(() => {
    if (drawerOpen) return;

    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    if (!iframe || !doc) return;

    const selection = doc.getSelection();
    const text = selection?.toString().trim() ?? "";
    if (!text || !selection || selection.rangeCount === 0) {
      setSelectedText("");
      setTooltipPosition(null);
      return;
    }

    // The selection rect is in the iframe's viewport coordinates.
    // Translate to parent viewport so the fixed-positioned tooltip lands
    // exactly above the highlighted text.
    const selectionRect = selection.getRangeAt(0).getBoundingClientRect();
    const iframeRect = iframe.getBoundingClientRect();

    setSelectedText(text);
    setTooltipPosition({
      x: iframeRect.left + selectionRect.left + selectionRect.width / 2,
      y: iframeRect.top + selectionRect.top,
      yBottom: iframeRect.top + selectionRect.bottom,
    });
  }, [drawerOpen]);

  const handleIframeClick = useCallback((event: MouseEvent) => {
    const target = event.target as HTMLElement | null;
    const linkEl = target?.closest?.("a") as HTMLAnchorElement | null;
    if (!linkEl) return;
    const rawHref = linkEl.getAttribute("href");
    if (!rawHref || SCRIPT_LINK.test(rawHref)) return;
    // A jump link ("#notes", a table of contents). The snapshot's <base> makes
    // it an address on the original site, so left alone the frame navigates
    // there and shows an error page in place of the saved page (PIP-440). Scroll
    // to the section inside the saved page instead.
    if (rawHref.startsWith("#")) {
      event.preventDefault();
      const doc = linkEl.ownerDocument;
      const id = fragmentId(rawHref);
      const section = id ? (doc.getElementById(id) ?? doc.getElementsByName(id)[0]) : null;
      if (section) section.scrollIntoView();
      else if (!id || id.toLowerCase() === "top") doc.defaultView?.scrollTo(0, 0);
      return;
    }
    // Prevent the iframe from navigating itself when a link is clicked.
    event.preventDefault();
    // Cmd/Ctrl/Shift-click asks for a new tab, which the sandbox (no
    // allow-popups) will not open from inside the frame.
    if (event.metaKey || event.ctrlKey || event.shiftKey) {
      openLink(linkEl.href);
      return;
    }
    // Enter on a focused link clicks it without a mouse press: open the menu
    // at the link, and give the link its focus back when the menu closes.
    if (event.detail === 0) {
      const linkRect = linkEl.getBoundingClientRect();
      const iframeRect = iframeRef.current?.getBoundingClientRect();
      setLinkTooltip({
        href: linkEl.href,
        title: linkTitle(linkEl.getAttribute("title") || linkEl.textContent, rawHref, linkEl.href),
        x: (iframeRect?.left ?? 0) + linkRect.left + linkRect.width / 2,
        y: (iframeRect?.top ?? 0) + linkRect.bottom,
        opener: linkEl,
      });
    }
  }, []);

  // A middle click asks for a new tab, which the sandbox will not open itself.
  const handleIframeAuxClick = useCallback((event: MouseEvent) => {
    if (event.button !== 1) return;
    const linkEl = (event.target as HTMLElement | null)?.closest?.("a") as HTMLAnchorElement | null;
    if (!linkEl || !isAddressLink(linkEl.getAttribute("href"))) return;
    event.preventDefault();
    openLink(linkEl.href);
  }, []);

  const handleIframeMouseDown = useCallback((event: MouseEvent) => {
    const target = event.target as HTMLElement | null;

    // A press on a link to an address is about the link, not a highlight in
    // it. A named anchor (<a name="sec1"> around a heading), a jump link and a
    // script link fall through, so a highlight in them still opens.
    const linkEl = target?.closest?.("a") as HTMLAnchorElement | null;
    const rawHref = linkEl?.getAttribute("href") ?? null;
    if (linkEl && linkEl.href && isAddressLink(rawHref)) {
      const plainLeftClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey;
      // A plain left click opens the menu. A right click keeps the browser's
      // own link menu, and a modified or middle click opens a new tab.
      if (plainLeftClick) {
        event.preventDefault();
        event.stopPropagation();
        const iframe = iframeRef.current;
        const iframeRect = iframe?.getBoundingClientRect();
        setLinkTooltip({
          href: linkEl.href,
          title: linkTitle(linkEl.getAttribute("title") || linkEl.textContent, rawHref, linkEl.href),
          x: (iframeRect?.left ?? 0) + event.clientX,
          y: (iframeRect?.top ?? 0) + event.clientY,
          opener: linkEl,
        });
        return;
      }
      setLinkTooltip(null);
      return;
    }

    // A click anywhere else in the page puts the link menu away (clicks outside
    // the iframe do it through the menu's own listener).
    setLinkTooltip(null);

    const markEl = target?.closest?.(
      `[${HIGHLIGHT_ATTR}]`,
    ) as HTMLElement | null;
    if (!markEl) return;

    const id = markEl.getAttribute(HIGHLIGHT_ATTR);
    if (!id) return;

    event.preventDefault();
    event.stopPropagation();
    setEditingHighlightId(id);
    setSelectedText("");
    setTooltipPosition(null);
    setDrawerOpen(true);
  }, []);

  const dismissTooltip = useCallback(() => {
    setSelectedText("");
    setTooltipPosition(null);
    iframeRef.current?.contentDocument?.getSelection()?.removeAllRanges();
  }, []);

  const handleIframeScroll = useCallback(() => {
    // Tooltip coordinates were captured at selection time — invalidate them
    // on scroll instead of trying to re-track. The link menu too.
    dismissTooltip();
    setLinkTooltip(null);
  }, [dismissTooltip]);

  // The snapshot is ready as soon as it is parsed: `load` waits for every image
  // and ad on the page, and a pop-up saved with it (PIP-725) would keep it from
  // scrolling until then. Its lock is lifted here, and the link handlers attach
  // now too, so an early click stays in the snapshot. The pop-up itself goes on
  // `load` (below), once the page's own stylesheets say what is showing. The
  // parsed document has no event to listen for from here, so it is polled.
  useEffect(() => {
    if (!snapshotHtml) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      const doc = iframeRef.current?.contentDocument;
      // The frame left the snapshot, or 10 s went by: `onLoad` still does the work.
      if (!doc || ++tries > 200) {
        window.clearInterval(timer);
        return;
      }
      if (doc.URL !== "about:srcdoc" || doc.readyState === "loading") return;
      window.clearInterval(timer);
      // Best effort: a failure here must not keep the links and highlights from attaching.
      try {
        releaseSnapshotLocks(doc, { removePopUps: false });
      } catch {
        // The snapshot keeps its lock; it still opens.
      }
      setIframeReady(true);
    }, 50);
    return () => window.clearInterval(timer);
  }, [snapshotHtml]);

  // Wire up listeners + apply highlights once the iframe document is ready
  // and re-run whenever highlights or the document instance change.
  useEffect(() => {
    const iframe = iframeRef.current;
    const doc = iframe?.contentDocument;
    if (!iframe || !doc || !iframeReady) return;

    applyHighlightsToDoc(doc);
    applySearchToDoc(doc);

    doc.addEventListener("mouseup", handleIframeMouseUp);
    doc.addEventListener("mousedown", handleIframeMouseDown);
    doc.addEventListener("click", handleIframeClick);
    doc.addEventListener("auxclick", handleIframeAuxClick);
    // Listen on the iframe document (not contentWindow) so cleanup stays
    // same-origin even if the frame later navigates cross-origin.
    doc.addEventListener("scroll", handleIframeScroll, true);

    return () => {
      try {
        clearIframeSearchMarks(doc);
      } catch {
        // Frame may have navigated away from the srcDoc snapshot.
      }
      safeRemoveEventListener(doc, "mouseup", handleIframeMouseUp);
      safeRemoveEventListener(doc, "mousedown", handleIframeMouseDown);
      safeRemoveEventListener(doc, "click", handleIframeClick);
      safeRemoveEventListener(doc, "auxclick", handleIframeAuxClick);
      safeRemoveEventListener(doc, "scroll", handleIframeScroll, true);
    };
    // `highlightsKey` is in the dep list so listeners + marks refresh whenever
    // the persisted highlight set actually changes (vs. on every render).
  }, [
    iframeReady,
    highlightsKey,
    applyHighlightsToDoc,
    applySearchToDoc,
    handleIframeMouseUp,
    handleIframeMouseDown,
    handleIframeClick,
    handleIframeAuxClick,
    handleIframeScroll,
  ]);

  useEffect(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !iframeReady) return;
    applySearchToDoc(doc);
  }, [iframeReady, searchQuery, currentMatchIndex, applySearchToDoc]);

  // Closing the parent drawer should clear any leftover selection/tooltip.
  useEffect(() => {
    if (!drawerOpen) {
      iframeRef.current?.contentDocument?.getSelection()?.removeAllRanges();
    }
  }, [drawerOpen]);

  // Inject CSS zoom inside the iframe document so coordinates stay unaffected.
  useEffect(() => {
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !iframeReady) return;
    let styleEl = doc.getElementById("mc-zoom") as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = doc.createElement("style") as HTMLStyleElement;
      styleEl.id = "mc-zoom";
      doc.head?.appendChild(styleEl);
    }
    styleEl.textContent = `:root { zoom: ${zoom} !important; }`;
  }, [zoom, iframeReady]);

  // ────────────────────────────────────────────────────────────────────────
  // Tooltip → drawer transition handlers
  // ────────────────────────────────────────────────────────────────────────
  const openDrawerForNewHighlight = () => {
    setTextToHighlight(selectedText);
    setSelectedText("");
    setTooltipPosition(null);
    iframeRef.current?.contentDocument?.getSelection()?.removeAllRanges();
    setDrawerOpen(true);
  };

  // ────────────────────────────────────────────────────────────────────────
  // Render
  // ────────────────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin" />
        <span className="text-xs">Loading saved snapshot…</span>
      </div>
    );
  }

  if (error || !snapshotHtml) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
        <ShieldAlert className="h-6 w-6 text-muted-foreground" />
        <p className="text-sm text-muted-foreground max-w-sm">
          {error ?? "Saved snapshot is not available."}
        </p>
        <p className="text-xs text-muted-foreground">
          Switch to the Text view to highlight the readable extracted content.
        </p>
      </div>
    );
  }

  return (
    <div ref={viewerContainerRef} tabIndex={-1} className="relative w-full h-full flex flex-col outline-none">
      <div className="shrink-0 px-3 pt-2 pb-1 bg-background border-b border-border flex items-center gap-2">
        <div className="flex-1">
          <DocumentSearch
            inputRef={searchInputRef}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            matchCount={matchCount}
            currentMatch={currentMatchIndex}
            onPrevious={previousMatch}
            onNext={nextMatch}
            onClear={clearSearch}
          />
        </div>
        <ZoomControls
          zoom={zoom}
          onZoomIn={() => setZoom(z => Math.min(+(z + 0.25).toFixed(2), 2.0))}
          onZoomOut={() => setZoom(z => Math.max(+(z - 0.25).toFixed(2), 0.5))}
          onReset={() => setZoom(1.0)}
        />
      </div>
      <div className="flex-1 min-h-0 relative">
      <iframe
        ref={iframeRef}
        key={archiveId}
        srcDoc={snapshotHtml}
        title="Saved snapshot (highlightable)"
        // `allow-same-origin` (without `allow-scripts`) keeps the iframe in
        // the parent's origin so we can read the DOM while preventing any
        // archived scripts from running and interfering with our selection
        // bridge or highlight wrappers.
        sandbox="allow-same-origin"
        className="w-full h-full border-0 bg-background"
        onLoad={(event) => {
          // Once everything has loaded: the pop-up saved with the page goes,
          // with its lock (PIP-725, see above).
          const doc = event.currentTarget.contentDocument;
          if (doc) {
            try {
              releaseSnapshotLocks(doc);
            } catch {
              // The pop-up stays; the snapshot still opens.
            }
            // A search run at parse may count text in the pop-up just removed, and
            // its scroll target has moved now that the images are in.
            applySearchToDoc(doc);
          }
          setIframeReady(true);
        }}
      />
      </div>

      {linkTooltip && (
        <LinkActionMenu
          // A new menu for each click, so one link's save in progress never shows on another.
          key={`${linkTooltip.href}@${linkTooltip.x},${linkTooltip.y}`}
          target={linkTooltip}
          projectId={linkActionsProject ?? undefined}
          onClose={closeLinkMenu}
        />
      )}

      {selectedText && tooltipPosition && (
        <div data-selection-tooltip>
          <TextSelectionTooltip
            selectedText={selectedText}
            position={tooltipPosition}
            onHighlight={openDrawerForNewHighlight}
            onDismiss={dismissTooltip}
          />
        </div>
      )}

      <HighlightDrawer
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open);
          if (!open) {
            setTextToHighlight("");
            setEditingHighlightId(null);
          }
        }}
        selectedText={textToHighlight}
        documentId={archiveId}
        editingHighlightId={editingHighlightId}
        defaultProjectId={defaultProjectId}
        hideProjectSelector={!!defaultProjectId}
      />
    </div>
  );
}

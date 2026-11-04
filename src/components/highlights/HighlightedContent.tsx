import { useEffect, useCallback, useMemo, useRef } from "react";
import { useHighlights } from "@/contexts/HighlightsContext";
import {
  ensureDocumentHighlights,
  scheduleNonBlockingTask,
  syncDocumentHighlightsIncremental,
} from "@/utils/applyDocumentHighlights";

interface HighlightedContentProps {
  children: React.ReactNode;
  documentId: string;
  onHighlightClick?: (highlightId: string) => void;
  /**
   * Changes when the document's markup is rebuilt under the highlights (statute
   * links arriving, PIP-1381): the saved highlights are put on the new markup.
   */
  contentVersion?: string | number;
}

export function HighlightedContent({
  children,
  documentId,
  onHighlightClick,
  contentVersion = 0,
}: HighlightedContentProps) {
  const { highlights } = useHighlights();
  const containerRef = useRef<HTMLDivElement>(null);
  const appliedHighlightIdsRef = useRef<Set<string>>(new Set());

  const documentHighlights = useMemo(
    () => highlights.filter((h) => h.documentId === documentId),
    [highlights, documentId]
  );

  const highlightsRef = useRef(documentHighlights);
  highlightsRef.current = documentHighlights;

  useEffect(() => {
    appliedHighlightIdsRef.current = new Set();
  }, [documentId, contentVersion]);

  const highlightsKey = useMemo(
    () =>
      documentHighlights
        .map((h) => `${h.id}:${h.color}:${h.text.length}`)
        .join("|"),
    [documentHighlights]
  );

  const handleClick = useCallback(
    (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const highlightId = target.dataset.highlightId;

      if (highlightId && onHighlightClick) {
        e.preventDefault();
        e.stopPropagation();
        onHighlightClick(highlightId);
      }
    },
    [onHighlightClick]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.addEventListener("click", handleClick);
    return () => container.removeEventListener("click", handleClick);
  }, [handleClick]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;

    const cancelScheduled = scheduleNonBlockingTask(() => {
      if (cancelled) return;

      if (appliedHighlightIdsRef.current.size === 0) {
        ensureDocumentHighlights(container, highlightsRef.current);
        appliedHighlightIdsRef.current = new Set(highlightsRef.current.map((h) => h.id));
        return;
      }

      appliedHighlightIdsRef.current = syncDocumentHighlightsIncremental(
        container,
        highlightsRef.current,
        appliedHighlightIdsRef.current
      );
    });

    return () => {
      cancelled = true;
      cancelScheduled();
    };
  }, [highlightsKey, contentVersion]);

  return (
    <div ref={containerRef} className="highlighted-content">
      {children}
    </div>
  );
}

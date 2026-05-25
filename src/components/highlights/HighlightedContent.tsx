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
}

export function HighlightedContent({ children, documentId, onHighlightClick }: HighlightedContentProps) {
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
  }, [documentId]);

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
  }, [highlightsKey]);

  return (
    <div ref={containerRef} className="highlighted-content">
      {children}
    </div>
  );
}

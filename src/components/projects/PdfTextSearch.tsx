import { useEffect, useRef, type RefObject } from "react";
import { DocumentSearch } from "@/components/DocumentSearch";
import { useDocumentTextSearch } from "@/hooks/useDocumentTextSearch";
import { useInDocumentSearchShortcut } from "@/hooks/useInDocumentSearchShortcut";
import {
  applyPdfTextSearch,
  scrollToPdfSearchMatch,
} from "@/utils/pdfTextSearch";

interface PdfTextSearchProps {
  containerRef: RefObject<HTMLElement | null>;
  /** Re-run search when PDF pages finish rendering */
  contentVersion?: number;
}

export function PdfTextSearch({
  containerRef,
  contentVersion = 0,
}: PdfTextSearchProps) {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);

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

  useInDocumentSearchShortcut(barRef, searchInputRef);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const count = applyPdfTextSearch(
      container,
      searchQuery,
      currentMatchIndex
    );
    setMatchCount(count);
  }, [searchQuery, currentMatchIndex, contentVersion, containerRef, setMatchCount]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !searchQuery) return;
    const timer = setTimeout(
      () => scrollToPdfSearchMatch(container, currentMatchIndex),
      50
    );
    return () => clearTimeout(timer);
  }, [currentMatchIndex, searchQuery, contentVersion, containerRef]);

  return (
    <div ref={barRef} tabIndex={-1} className="shrink-0 px-3 pt-2 pb-1 border-b border-border outline-none">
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
  );
}

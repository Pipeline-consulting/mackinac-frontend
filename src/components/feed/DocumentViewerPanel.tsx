import { useState, useEffect, useMemo, useRef, useCallback, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  ExternalLink, 
  ArrowLeft,
  MessageCircle,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Loader2
} from "lucide-react";
import { DocumentSearch } from "@/components/DocumentSearch";
import { SaveToProjectDialog } from "@/components/feed/SaveToProjectDialog";
import { ContentParser } from "@/components/ContentParser";
import { RegulationTabs } from "@/components/RegulationTabs";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { DocumentViewerOriginalContent } from "@/components/feed/DocumentViewerOriginalContent";
import "@/styles/legal-document.css";
import { useDocument } from "@/hooks/useDocument";
import { summaryErrorMessage, useSummary, useWriteDocumentSummary } from "@/hooks/useSummary";
import { useDocumentTextSearch } from "@/hooks/useDocumentTextSearch";
import { useRetainedScroll } from "@/hooks/useRetainedScroll";
import type { OpenReaderDocument, StepReaderDocument } from "@/components/feed/useDocumentTabs";
import { MclSectionFrame } from "@/components/mcl-navigation/MclSectionNav";
import type { MclSectionRef } from "@/lib/api";
import { mclNavigationSection } from "@/utils/mclNavigation";
import type { ReaderScrollStore } from "@/utils/readerScroll";
import { useInDocumentSearchShortcut } from "@/hooks/useInDocumentSearchShortcut";
import { formatLocalDate } from "@/utils/dateUtils";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { documentOriginalUrl } from "@/utils/originalSource";
import { fiscalViewerChrome, isFiscalAnalysisDocument } from "@/utils/formatFiscalAnalysis";
import { billViewerChrome } from "@/utils/formatBillDocument";
import { agOpinionViewerChrome, isAgOpinionDocument } from "@/utils/formatAgOpinion";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { useViewHistory } from "@/contexts/ViewHistoryContext";
import { useProjects } from "@/contexts/ProjectsContext";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DocumentViewerPanelProps {
  docId: string;
  searchQuery?: string;
  hideSaveAction?: boolean;
  defaultProjectId?: string;
  /** Opens a cross-referenced statute in a tab beside this one; without it the link opens a browser tab. */
  onOpenDocument?: OpenReaderDocument;
  /** The tab list's scroll positions; only readers with tabs remember where they were (PIP-1381). */
  readerScroll?: ReaderScrollStore;
  /** Uses the reader as a full-page Library view without document tabs. */
  singleDocumentMode?: boolean;
  onExitReader?: () => void;
  /** Shown at the right of the search row, e.g. the Ask JACK button. */
  toolbarAction?: ReactNode;
  /**
   * Shows the previous or next statute section in place of this one (PIP-1562);
   * without it a section opens like a cross-reference.
   */
  onStepDocument?: StepReaderDocument;
}

export function DocumentViewerPanel({
  docId,
  searchQuery: initialSearchQuery = '',
  hideSaveAction = false,
  defaultProjectId,
  onOpenDocument,
  readerScroll,
  onStepDocument,
  singleDocumentMode = false,
  onExitReader,
  toolbarAction,
}: DocumentViewerPanelProps) {
  const navigate = useNavigate();
  const { addToHistory } = useViewHistory();
  const { linkedDocuments } = useProjects();

  // TanStack Query hooks
  const { data: documentData, isLoading: isLoadingDocument } = useDocument(docId);
  const {
    data: summaryData,
    isLoading: isLoadingSummary,
    isError: isSummaryQueryError,
    error: summaryQueryError,
  } = useSummary(docId);
  const {
    mutate: writeSummary,
    isPending: isWritingSummary,
    error: writeError,
    reset: resetWriteSummary,
  } = useWriteDocumentSummary(docId);
  const isSummaryBusy = isLoadingSummary || isWritingSummary;
  const hasSummary = Boolean(summaryData?.summary);
  const summaryError = writeError ?? (isSummaryQueryError ? summaryQueryError : null);

  useEffect(() => {
    resetWriteSummary();
  }, [docId, resetWriteSummary]);

  const {
    searchQuery: searchQueryLocal,
    matchCount,
    currentMatchIndex,
    setSearchQuery: setSearchQueryLocal,
    setMatchCount,
    clear: clearSearch,
    next: nextMatch,
    previous: previousMatch,
  } = useDocumentTextSearch(initialSearchQuery);

  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [isHeaderVisible, setIsHeaderVisible] = useState(true);
  const [selectedText, setSelectedText] = useState("");
  const [textToHighlight, setTextToHighlight] = useState(""); // Preserved text for drawer
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState("original");
  
  const lastScrollTop = useRef(0);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const viewerContentRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const viewerContainerRef = useRef<HTMLDivElement>(null);

  useInDocumentSearchShortcut(viewerContainerRef, searchInputRef);

  // Handle scroll to show/hide header
  const handleScroll = useCallback((e: Event) => {
    const target = e.target as HTMLElement;
    const scrollTop = target.scrollTop;
    const isScrollingDown = scrollTop > lastScrollTop.current && scrollTop > 50;
    
    setIsHeaderVisible(!isScrollingDown);
    lastScrollTop.current = scrollTop;
  }, []);

  // Sync initial search query
  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQueryLocal(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  // Track document view in history
  useEffect(() => {
    if (documentData && docId) {
      const content = documentData.raw_data || documentData;
      // raw_data.source is authoritative — the backend's top-level
      // `source` is "Unknown" for some document types (e.g. Michigan
      // Constitution Archive), so prefer content.source and only fall
      // back to the top-level field if raw_data lacks it.
      const sourceName: string = content.source || documentData.source || 'Unknown';
      const sourceId: string | undefined = content.source_id || documentData.source_id;

      const historyItem = {
        id: docId,
        title: content.title || content.section_number || 'Untitled Document',
        sourceName,
        sourceId,
        section_number: content.section_number,
        department: content.department,
        bureau: content.bureau,
        chapter: content.chapter,
        legislativeCycle: content.legislative_cycle || undefined,
        isRepealed: content.is_repealed === true || undefined,
      };

      addToHistory(historyItem);
    }
  }, [documentData, docId, addToHistory]);

  // Attach scroll listener to ScrollArea viewport
  useEffect(() => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea) return;
    
    // Find the viewport element within ScrollArea
    const viewport = scrollArea.querySelector('[data-radix-scroll-area-viewport]');
    if (!viewport) return;
    
    viewport.addEventListener('scroll', handleScroll);
    return () => viewport.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  const clearTextSelection = useCallback(() => {
    setSelectedText("");
    setSelectionPosition(null);
  }, []);

  const handleHighlightMarkClick = useCallback((highlightId: string) => {
    setEditingHighlightId(highlightId);
    setIsHighlightDrawerOpen(true);
  }, []);

  // Update tooltip state without re-rendering the document body (deferred to next frame).
  const handleTextSelectionMouseUp = useCallback(() => {
    if (activeTab !== "original") return;

    requestAnimationFrame(() => {
      const container = viewerContentRef.current;
      const selection = window.getSelection();
      if (!container || !selection || selection.rangeCount === 0) {
        clearTextSelection();
        return;
      }

      const anchor = selection.anchorNode;
      if (!anchor || !container.contains(anchor)) {
        clearTextSelection();
        return;
      }

      const text = selection.toString().trim();
      if (!text) {
        clearTextSelection();
        return;
      }

      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        clearTextSelection();
        return;
      }

      setSelectedText(text);
      setSelectionPosition({
        x: rect.left + rect.width / 2,
        y: rect.top - 10,
      });
    });
  }, [activeTab, clearTextSelection]);

  useEffect(() => {
    document.addEventListener("mouseup", handleTextSelectionMouseUp);
    return () => document.removeEventListener("mouseup", handleTextSelectionMouseUp);
  }, [handleTextSelectionMouseUp]);

  useEffect(() => {
    const scrollRoot = scrollAreaRef.current;
    if (!scrollRoot) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-selection-tooltip]")) return;
      if (viewerContentRef.current?.contains(target)) return;
      clearTextSelection();
    };

    scrollRoot.addEventListener("pointerdown", handlePointerDown);
    return () => scrollRoot.removeEventListener("pointerdown", handlePointerDown);
  }, [clearTextSelection]);

  const handleHighlightClick = () => {
    setTextToHighlight(selectedText);
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
    setIsHighlightDrawerOpen(true);
  };

  const handleDismissTooltip = () => {
    setSelectedText("");
    setSelectionPosition(null);
    window.getSelection()?.removeAllRanges();
  };

  // Check if document is saved to any project
  const isDocumentSavedToProject = linkedDocuments.some(doc => doc.docId === docId);

  // Transform document data
  const transformedRegulation = useMemo(() => {
    if (!documentData) return null;
    const content = documentData.raw_data || documentData;
    const fiscal = isFiscalAnalysisDocument(content) || isFiscalAnalysisDocument(documentData);
    const viewerChrome = fiscal
      ? fiscalViewerChrome({ ...content, content: content.content || documentData.content })
      : isAgOpinionDocument(content)
        ? agOpinionViewerChrome(content)
        : billViewerChrome(content);

    return {
      id: content._id || documentData.id || docId,
      title: viewerChrome?.title || content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || docId,
      department: documentData.source || content.source || 'Unknown Department',
      division:
        viewerChrome?.division ||
        content.act_info?.act_description ||
        [content.article_name, content.article_title].filter(Boolean).join(' - ') ||
        'Regulatory Affairs',
      filed: content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A',
      effective: content.is_active ? 'Active' : 'N/A',
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      sourceId: documentData.source_id || content.source_id,
      sourceName: documentData.source || content.source,
      description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
      // The original: its own page or file on the web, opened in a new tab (PIP-896).
      sourceUrl: documentOriginalUrl(viewerChrome?.sourceUrl, content, documentData),
      bureau: documentData.bureau,
      section_number: fiscal
        ? ''
        : documentData.section_number || content.section_number || String(content.section_id || ''),
      last_updated: viewerChrome?.analysisDate
        || (content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated),
      effective_status: documentData.effective_status,
      content: documentData.content,
      source: documentData.source,
    };
  }, [documentData, docId]);

  const formattedDocument = useMemo(() => {
    if (!documentData) return null;
    try {
      if (documentData.raw_data) {
        return formatDocumentBySource({ ...documentData.raw_data, ...documentData });
      } else {
        return formatDocumentBySource(documentData);
      }
    } catch (error) {
      console.error('[DocumentViewerPanel] Error formatting document:', error);
      return {
        id: documentData?.id || 'unknown',
        source: documentData?.source || 'Unknown Source',
        content: documentData?.content || 'No content available',
        raw_data: documentData || {},
        metadata: {
          title: documentData?.title || 'Untitled Document',
          article_name: undefined,
          article_title: undefined,
          source_url: documentData?.source_url,
          authors: undefined
        }
      };
    }
  }, [documentData]);

  useRetainedScroll(docId, activeTab, scrollAreaRef, formattedDocument !== null, readerScroll);

  // A Compiled Laws section can step to its neighbours and open its chapter (PIP-1562).
  const mclSection = mclNavigationSection(formattedDocument);
  const openMclSection = useMemo(() => {
    if (onStepDocument) {
      return (section: MclSectionRef, label: string) => onStepDocument(docId, { id: section.doc_id, title: label });
    }
    if (onOpenDocument) {
      return (section: MclSectionRef, label: string) => onOpenDocument({ id: section.doc_id, title: label });
    }
    return undefined;
  }, [docId, onOpenDocument, onStepDocument]);

  const handleGenerateSummary = useCallback(() => {
    writeSummary({ targetDocId: docId, force: hasSummary });
  }, [docId, hasSummary, writeSummary]);


  const handleChatClick = () => {
    const message = `I have a question about this regulation: ${transformedRegulation?.title || 'Unknown Regulation'}`;
    navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${docId}&from=regulation`);
  };

  const originalTabContent = useMemo(
    () => {
      if (!formattedDocument) return null;
      return (
        <MclSectionFrame sectionNumber={mclSection} docId={docId} onOpenSection={openMclSection}>
          <DocumentViewerOriginalContent
            docId={docId}
            formattedDocument={formattedDocument}
            searchQuery={searchQueryLocal}
            currentMatchIndex={currentMatchIndex}
            contentRef={viewerContentRef}
            onMatchesFound={setMatchCount}
            onHighlightMarkClick={handleHighlightMarkClick}
            onOpenDocument={onOpenDocument}
          />
        </MclSectionFrame>
      );
    },
    [
      docId,
      formattedDocument,
      searchQueryLocal,
      currentMatchIndex,
      handleHighlightMarkClick,
      onOpenDocument,
      mclSection,
      openMclSection,
    ]
  );

  const summaryTabContent = useMemo(
    () => (
      <div className="space-y-6">
        <Card className="border-0 shadow-none p-0">
          <CardHeader className="p-0 pb-3">
            <div className="flex items-center justify-between gap-3">
              <CardTitle className="text-lg">AI Summary</CardTitle>
              <Button
                variant="outline"
                size="sm"
                onClick={handleGenerateSummary}
                disabled={isSummaryBusy}
                className="flex items-center gap-2"
              >
                {isSummaryBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                {hasSummary ? "Regenerate" : "Generate"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isSummaryBusy ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            ) : (
              <div className="space-y-3">
                {summaryError && (
                  <p className="text-sm text-destructive">
                    {summaryErrorMessage(summaryError)}
                  </p>
                )}
                {hasSummary ? (
                  <ContentParser
                    content={summaryData!.summary}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                ) : !summaryError ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <p className="text-sm">Click "Generate" to create an AI summary.</p>
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    ),
    [
      handleGenerateSummary,
      isSummaryBusy,
      hasSummary,
      summaryError,
      summaryData,
      searchQueryLocal,
      currentMatchIndex,
      setMatchCount,
    ]
  );

  const tabs = useMemo(
    () => [
      {
        value: "original",
        label: "Original",
        content: originalTabContent,
      },
      {
        value: "summary",
        label: "Summary",
        content: summaryTabContent,
      },
    ],
    [originalTabContent, summaryTabContent]
  );

  if (isLoadingDocument) {
    return (
      <div className="h-full flex flex-col">
        <div className="p-4 border-b border-border">
          <Skeleton className="h-6 w-48 mb-2" />
          <Skeleton className="h-4 w-32" />
        </div>
        <div className="flex-1 p-4">
          <Skeleton className="h-full" />
        </div>
      </div>
    );
  }

  if (!transformedRegulation) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center text-muted-foreground">
          <p>Document not found</p>
        </div>
      </div>
    );
  }

  return (
    <div ref={viewerContainerRef} tabIndex={-1} className="h-full min-w-0 flex flex-col bg-white overflow-hidden outline-none">
      {/* Search - always visible at top */}
      <div className="flex shrink-0 items-center gap-2 bg-white px-3 pb-1 pt-2">
        {singleDocumentMode && onExitReader && (
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={onExitReader}
            aria-label="Back to library"
            title="Back to library"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
        )}
        <div className="min-w-0 flex-1">
          <DocumentSearch
            inputRef={searchInputRef}
            searchQuery={searchQueryLocal}
            onSearchChange={setSearchQueryLocal}
            matchCount={matchCount}
            currentMatch={currentMatchIndex}
            onPrevious={previousMatch}
            onNext={nextMatch}
            onClear={clearSearch}
          />
        </div>
        {toolbarAction}
      </div>

      {/* Header - slides up/down based on scroll */}
      <div
        className={`px-3 py-2 bg-white shrink-0 transition-all duration-300 ease-out overflow-hidden ${
          isHeaderVisible ? 'max-h-24 opacity-100' : 'max-h-0 opacity-0 py-0'
        }`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-semibold truncate">
              {transformedRegulation.title || 'Untitled Document'}
            </h2>
            <div className="flex items-center gap-2 flex-wrap text-xs text-muted-foreground">
              {transformedRegulation.section_number && (
                <>
                  <span>Section {transformedRegulation.section_number}</span>
                  <span>•</span>
                </>
              )}
              <span className="truncate">{transformedRegulation.division || 'Regulatory Affairs'}</span>
              {transformedRegulation.sourceUrl && (
                <>
                  <span>•</span>
                  <a 
                    href={transformedRegulation.sourceUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-shakespeare-600 hover:text-shakespeare-700 flex items-center gap-1 hover:underline shrink-0"
                  >
                    {isFiscalAnalysisDocument(documentData || transformedRegulation)
                      ? "Official PDF"
                      : "Original source"}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {singleDocumentMode && (
              <Select value={activeTab} onValueChange={setActiveTab}>
                <SelectTrigger className="h-9 w-[150px] bg-white">
                  <SelectValue aria-label="Document view" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="original">Original</SelectItem>
                  <SelectItem value="summary">AI summary</SelectItem>
                </SelectContent>
              </Select>
            )}
            {!hideSaveAction && (
              <Button 
                variant="outline"
                size="sm"
                onClick={() => setSaveDialogOpen(true)}
                className="flex items-center gap-1.5"
              >
                {isDocumentSavedToProject ? (
                  <BookmarkCheck className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">{isDocumentSavedToProject ? 'Saved' : 'Save'}</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1 min-h-0 min-w-0" ref={scrollAreaRef}>
        <div className="min-w-0">
          {singleDocumentMode ? (
            <div className="px-3 py-2">
              {activeTab === "summary" ? summaryTabContent : originalTabContent}
            </div>
          ) : hideSaveAction ? (
            <div className="px-3 py-2">{tabs[0].content}</div>
          ) : (
            <RegulationTabs
              tabs={tabs}
              defaultValue="original"
              onValueChange={setActiveTab}
            />
          )}
        </div>
      </ScrollArea>

      {/* Footer — resources panel mode */}
      {hideSaveAction && transformedRegulation.sourceUrl && (
        <div className="shrink-0 border-t border-border px-4 py-3 flex items-center justify-end">
          <a
            href={transformedRegulation.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            {isFiscalAnalysisDocument(documentData || transformedRegulation)
              ? "Official PDF"
              : "Original source"}
          </a>
        </div>
      )}

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && activeTab === "original" && (
        <div data-selection-tooltip className="pointer-events-none">
          <TextSelectionTooltip
            selectedText={selectedText}
            position={selectionPosition}
            onHighlight={handleHighlightClick}
            onDismiss={handleDismissTooltip}
          />
        </div>
      )}

      {/* Highlight Drawer */}
      <HighlightDrawer
        open={isHighlightDrawerOpen}
        onOpenChange={(open) => {
          setIsHighlightDrawerOpen(open);
          if (!open) {
            setTextToHighlight("");
            setEditingHighlightId(null);
            clearTextSelection();
            window.getSelection()?.removeAllRanges();
          }
        }}
        selectedText={textToHighlight}
        documentId={docId}
        editingHighlightId={editingHighlightId}
        defaultProjectId={defaultProjectId}
        hideProjectSelector={!!defaultProjectId}
      />

      {/* Save to Project Dialog */}
      {!hideSaveAction && (
        <SaveToProjectDialog
          open={saveDialogOpen}
          onOpenChange={setSaveDialogOpen}
          target={{
            kind: 'section',
            docId,
            title: transformedRegulation.title,
            sourceType:
              transformedRegulation.sourceName?.toLowerCase().includes('administrative') ||
              transformedRegulation.sourceName === 'Michigan Administrative Code'
                ? 'mac'
                : 'mcl',
            sectionNumber: transformedRegulation.section_number,
          }}
        />
      )}
    </div>
  );
}

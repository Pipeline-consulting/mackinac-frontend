import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  ExternalLink, 
  MessageCircle,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Loader2
} from "lucide-react";
import { DocumentSearch } from "@/components/DocumentSearch";
import { SaveToProjectDialog } from "@/components/feed/SaveToProjectDialog";
import { MACDocumentFormatter } from "@/components/MACDocumentFormatter";
import { MCLDocumentFormatter } from "@/components/MCLDocumentFormatter";
import { ConstitutionDocumentFormatter } from "@/components/ConstitutionDocumentFormatter";
import { MackinacArticleFormatter } from "@/components/MackinacArticleFormatter";
import { ContentParser } from "@/components/ContentParser";
import { RegulationTabs } from "@/components/RegulationTabs";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { HighlightedContent } from "@/components/highlights/HighlightedContent";
import "@/styles/legal-document.css";
import { useDocument } from "@/hooks/useDocument";
import { useSummary } from "@/hooks/useSummary";
import { formatLocalDate } from "@/utils/dateUtils";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { constructSourceUrl } from "@/utils/urlUtils";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { useViewHistory } from "@/contexts/ViewHistoryContext";
import { useProjects } from "@/contexts/ProjectsContext";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DocumentViewerPanelProps {
  docId: string;
  searchQuery?: string;
  hideSaveAction?: boolean;
  defaultProjectId?: string;
}

function isSelectionWithinElement(
  selection: Selection | null,
  element: HTMLElement | null
): boolean {
  if (!selection || !element || selection.isCollapsed) return false;

  const anchor = selection.anchorNode;
  const focus = selection.focusNode;
  if (!anchor || !focus) return false;

  return element.contains(anchor) && element.contains(focus);
}

export function DocumentViewerPanel({
  docId,
  searchQuery: initialSearchQuery = '',
  hideSaveAction = false,
  defaultProjectId,
}: DocumentViewerPanelProps) {
  const navigate = useNavigate();
  const { addToHistory } = useViewHistory();
  const { linkedDocuments } = useProjects();

  // TanStack Query hooks
  const { data: documentData, isLoading: isLoadingDocument } = useDocument(docId);
  const { data: summaryData, isLoading: isLoadingSummaryQuery, refetch: fetchSummary } = useSummary(docId, { enabled: false });

  // State
  const [searchQueryLocal, setSearchQueryLocal] = useState(initialSearchQuery);
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [summaryGenerated, setSummaryGenerated] = useState(false);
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
  const panelRef = useRef<HTMLDivElement>(null);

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
      const source = documentData.source || content.source;
      
      // Determine if MAC or MCL based on source
      const sourceType: 'mac' | 'mcl' = 
        source?.toLowerCase().includes('administrative') || source === 'Michigan Administrative Code'
          ? 'mac' 
          : 'mcl';
      
      const historyItem = {
        id: docId,
        title: content.title || content.section_number || 'Untitled Document',
        source: sourceType,
        section_number: content.section_number,
        department: content.department,
        bureau: content.bureau,
        chapter: content.chapter,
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

  // Handle text selection in original tab (document pane only)
  const handleTextSelection = useCallback(() => {
    if (activeTab !== "original") return;

    const selection = window.getSelection();
    const panel = panelRef.current;

    if (!isSelectionWithinElement(selection, panel)) {
      setSelectedText("");
      setSelectionPosition(null);
      return;
    }

    const text = selection?.toString().trim();

    if (text && text.length > 0) {
      const range = selection?.getRangeAt(0);
      const rect = range?.getBoundingClientRect();

      if (rect) {
        setSelectedText(text);
        setSelectionPosition({
          x: rect.left + rect.width / 2,
          y: rect.top - 10,
        });
      }
    } else {
      setSelectedText("");
      setSelectionPosition(null);
    }
  }, [activeTab]);

  const handleClickOutside = useCallback((e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-selection-tooltip]")) return;
    if (panelRef.current?.contains(target)) return;

    setSelectedText("");
    setSelectionPosition(null);
  }, []);

  useEffect(() => {
    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('mousedown', handleClickOutside);
    
    return () => {
      document.removeEventListener('mouseup', handleTextSelection);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [handleTextSelection, handleClickOutside]);

  const handleHighlightClick = () => {
    setTextToHighlight(selectedText); // Preserve the text before clearing selection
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

    return {
      id: content._id || documentData.id || docId,
      title: content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || docId,
      department: documentData.source || content.source || 'Unknown Department',
      division:
        content.act_info?.act_description ||
        [content.article_name, content.article_title].filter(Boolean).join(' - ') ||
        'Regulatory Affairs',
      filed: content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A',
      effective: content.is_active ? 'Active' : 'N/A',
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      sourceId: documentData.source_id || content.source_id,
      sourceName: documentData.source || content.source,
      description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
      sourceUrl: constructSourceUrl(
        documentData.source || content.source,
        documentData.section_number || content.section_number,
        content.source_url || documentData.source_url
      ),
      bureau: documentData.bureau,
      section_number: documentData.section_number || content.section_number || String(content.section_id || ''),
      last_updated: content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated,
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

  const handleGenerateSummary = async () => {
    try {
      await fetchSummary();
      setSummaryGenerated(true);
    } catch (error) {
      console.error("Error generating summary:", error);
    }
  };


  const handleChatClick = () => {
    const message = `I have a question about this regulation: ${transformedRegulation?.title || 'Unknown Regulation'}`;
    navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${docId}&from=regulation`);
  };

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

  // Build tabs content
  const tabs = [
    {
      value: 'original',
      label: 'Original',
      content: (
        <HighlightedContent 
          documentId={docId}
          onHighlightClick={(highlightId) => {
            setEditingHighlightId(highlightId);
            setIsHighlightDrawerOpen(true);
          }}
        >
          <div className="w-full">
            {formattedDocument ? (
              <div className="w-full min-w-0 break-words [overflow-wrap:anywhere]">
                {formattedDocument.source === 'Michigan Administrative Code' ? (
                  <MACDocumentFormatter 
                    content={formattedDocument.content}
                    title={formattedDocument.metadata?.title}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                ) : formattedDocument.source?.toLowerCase().includes('mackinac website') ? (
                  <MackinacArticleFormatter
                    content={formattedDocument.content}
                    title={formattedDocument.metadata?.title}
                    authors={formattedDocument.metadata?.authors}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                ) : formattedDocument.metadata?.article_name || formattedDocument.metadata?.article_title ? (
                  <ConstitutionDocumentFormatter
                    articleName={formattedDocument.metadata?.article_name}
                    articleTitle={formattedDocument.metadata?.article_title}
                    title={formattedDocument.metadata?.title}
                    content={formattedDocument.content}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                ) : formattedDocument.source === 'Michigan Compiled Laws' || 
                   formattedDocument.raw_data?.chapter || 
                   formattedDocument.raw_data?.act_info ? (
                  <MCLDocumentFormatter 
                    content={formattedDocument.content}
                    title={formattedDocument.metadata?.title}
                    actDescription={formattedDocument.raw_data?.act_info?.act_description || formattedDocument.raw_data?.act_info?.description}
                    actDocument={formattedDocument.raw_data?.act_info?.act_document || formattedDocument.raw_data?.act_info?.act_number}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                ) : (
                  <ContentParser 
                    content={formattedDocument.content}
                    searchQuery={searchQueryLocal}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                )}
              </div>
            ) : (
              <div className="text-center py-8">
                <p className="text-sm text-muted-foreground">No original documentation available.</p>
              </div>
            )}
          </div>
        </HighlightedContent>
      )
    },
    {
      value: 'summary',
      label: 'Summary',
      content: (
        <div className="space-y-6">
          <Card className="border-0 shadow-none p-0">
            <CardHeader className="p-0 pb-3">
              <div className="flex items-center justify-between gap-3">
                <CardTitle className="text-lg">AI Summary</CardTitle>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateSummary}
                  disabled={isLoadingSummaryQuery}
                  className="flex items-center gap-2"
                >
                  {isLoadingSummaryQuery ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  {summaryGenerated ? "Regenerate" : "Generate"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {isLoadingSummaryQuery ? (
                <div className="space-y-3">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                </div>
              ) : summaryData?.summary ? (
                <ContentParser 
                  content={summaryData.summary}
                  searchQuery={searchQueryLocal}
                  currentMatchIndex={currentMatchIndex}
                  onMatchesFound={setMatchCount}
                />
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <p className="text-sm">Click "Generate" to create an AI summary.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )
    }
  ];

  return (
    <div ref={panelRef} className="h-full min-w-0 flex flex-col bg-white overflow-hidden">
      {/* Search - always visible at top */}
      <div className="px-3 pt-2 pb-1 bg-white shrink-0">
        <DocumentSearch
          searchQuery={searchQueryLocal}
          onSearchChange={(query) => {
            setSearchQueryLocal(query);
            setCurrentMatchIndex(0);
          }}
          matchCount={matchCount}
          currentMatch={currentMatchIndex}
          onPrevious={() => {
            setCurrentMatchIndex((prev) =>
              prev > 0 ? prev - 1 : matchCount - 1
            );
          }}
          onNext={() => {
            setCurrentMatchIndex((prev) =>
              prev < matchCount - 1 ? prev + 1 : 0
            );
          }}
          onClear={() => {
            setSearchQueryLocal("");
            setCurrentMatchIndex(0);
            setMatchCount(0);
          }}
        />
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
                    Source
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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
          {hideSaveAction ? (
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
            Open Source
          </a>
        </div>
      )}

      {/* Text Selection Tooltip */}
      {selectedText && selectionPosition && activeTab === "original" && (
        <div data-selection-tooltip>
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
          documentId={docId}
          documentTitle={transformedRegulation.title}
          documentSource={
            transformedRegulation.sourceName?.toLowerCase().includes('administrative') ||
            transformedRegulation.sourceName === 'Michigan Administrative Code'
              ? 'mac'
              : 'mcl'
          }
          sectionNumber={transformedRegulation.section_number}
        />
      )}
    </div>
  );
}

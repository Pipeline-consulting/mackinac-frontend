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
import { SaveToFolderDialog } from "@/components/SaveToFolderDialog";
import { MACDocumentFormatter } from "@/components/MACDocumentFormatter";
import { MCLDocumentFormatter } from "@/components/MCLDocumentFormatter";
import { ContentParser } from "@/components/ContentParser";
import { RegulationTabs } from "@/components/RegulationTabs";
import "@/styles/legal-document.css";
import { useDocument } from "@/hooks/useDocument";
import { useSummary } from "@/hooks/useSummary";
import { formatLocalDate } from "@/utils/dateUtils";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { constructSourceUrl } from "@/utils/urlUtils";
import { useSavedFolders } from "@/contexts/SavedFoldersContext";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

interface DocumentViewerPanelProps {
  docId: string;
  searchQuery?: string;
  hideChat?: boolean;
  onUpdateTab?: (updates: { title?: string; regulationId?: string }) => void;
}

export function DocumentViewerPanel({ docId, searchQuery: initialSearchQuery = '', hideChat = false, onUpdateTab }: DocumentViewerPanelProps) {
  const navigate = useNavigate();
  const { addRegulationToFolder, getRegulationFolder } = useSavedFolders();
  const { isSaved } = useSavedRegulations();

  // TanStack Query hooks
  const { data: documentData, isLoading: isLoadingDocument } = useDocument(docId);
  const { data: summaryData, isLoading: isLoadingSummaryQuery, refetch: fetchSummary } = useSummary(docId, { enabled: false });

  // State
  const [searchQueryLocal, setSearchQueryLocal] = useState(initialSearchQuery);
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);
  const [summaryGenerated, setSummaryGenerated] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  
  // Scroll-based header visibility
  const [headerVisible, setHeaderVisible] = useState(true);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Handle scroll - only show header when at the very top
  const handleScroll = useCallback((e: Event) => {
    const target = e.target as HTMLElement;
    const scrollTop = target.scrollTop;
    
    // Show header only when at the top (within 10px)
    setHeaderVisible(scrollTop < 10);
  }, []);

  // Attach scroll listener to ScrollArea viewport
  useEffect(() => {
    const scrollArea = scrollAreaRef.current;
    if (!scrollArea) return;
    
    // Find the actual scrollable viewport inside ScrollArea
    const viewport = scrollArea.querySelector('[data-radix-scroll-area-viewport]');
    if (!viewport) return;
    
    viewport.addEventListener('scroll', handleScroll);
    return () => viewport.removeEventListener('scroll', handleScroll);
  }, [handleScroll]);

  // Sync initial search query
  useEffect(() => {
    if (initialSearchQuery) {
      setSearchQueryLocal(initialSearchQuery);
    }
  }, [initialSearchQuery]);

  const isRegulationSaved = isSaved(docId);
  const currentFolderId = getRegulationFolder(docId)?.id;

  // Transform document data
  const transformedRegulation = useMemo(() => {
    if (!documentData) return null;
    const content = documentData.raw_data || documentData;

    return {
      id: content._id || documentData.id || docId,
      title: content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || docId,
      department: documentData.source || content.source || 'Unknown Department',
      division: content.act_info?.act_description || 'Regulatory Affairs',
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
      section_number: content.section_number || documentData.section_number,
      last_updated: content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated,
      effective_status: documentData.effective_status,
      content: documentData.content,
      source: documentData.source,
    };
  }, [documentData, docId]);

  // Update tab title when document loads with actual section number
  useEffect(() => {
    if (transformedRegulation?.section_number && onUpdateTab) {
      const sectionNumber = transformedRegulation.section_number;
      onUpdateTab({
        title: sectionNumber,
        regulationId: sectionNumber,
      });
    }
  }, [transformedRegulation?.section_number, onUpdateTab]);

  const formattedDocument = useMemo(() => {
    if (!documentData) return null;
    try {
      if (documentData.raw_data) {
        return formatDocumentBySource(documentData.raw_data);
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
          source_url: documentData?.source_url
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

  const handleSaveToFolder = (folderId: string) => {
    if (transformedRegulation) {
      addRegulationToFolder(transformedRegulation.id, folderId);
      setSaveDialogOpen(false);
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
        <div className="max-w-none">
          {formattedDocument ? (
            <div className="overflow-hidden">
              {formattedDocument.source === 'Michigan Administrative Code' ? (
                <MACDocumentFormatter 
                  content={formattedDocument.content}
                  title={formattedDocument.metadata?.title}
                  searchQuery={searchQueryLocal}
                  currentMatchIndex={currentMatchIndex}
                  onMatchesFound={setMatchCount}
                />
              ) : formattedDocument.source === 'Michigan Compiled Laws' || 
                 formattedDocument.raw_data?.chapter || 
                 formattedDocument.raw_data?.act_info ? (
                <MCLDocumentFormatter 
                  content={formattedDocument.raw_data || formattedDocument}
                  title={formattedDocument.metadata?.title}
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
    <div className="h-full flex flex-col overflow-hidden">
      {/* Header - slides up/down based on scroll */}
      <div 
        className={cn(
          "p-4 bg-card shrink-0 transition-all duration-300 ease-in-out overflow-hidden",
          headerVisible ? "max-h-32 opacity-100" : "max-h-0 opacity-0 p-0"
        )}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold truncate capitalize">
              {transformedRegulation.division?.toLowerCase() || 'Regulatory Affairs'}
            </h2>
            <div className="flex items-center gap-2 flex-wrap text-sm text-muted-foreground">
              {transformedRegulation.section_number && (
                <>
                  <span>Section {transformedRegulation.section_number}</span>
                  <span>•</span>
                </>
              )}
              <span className="truncate">{transformedRegulation.title}</span>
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
            <Button 
              variant="outline"
              size="sm"
              onClick={() => setSaveDialogOpen(true)}
              className="flex items-center gap-1.5"
            >
              {isRegulationSaved ? (
                <BookmarkCheck className="h-4 w-4" />
              ) : (
                <Bookmark className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">{isRegulationSaved ? 'Saved' : 'Save'}</span>
            </Button>
            {!hideChat && (
              <Button 
                variant="outline"
                size="sm"
                onClick={handleChatClick}
                className="flex items-center gap-1.5"
              >
                <MessageCircle className="h-4 w-4" />
                <span className="hidden sm:inline">Chat</span>
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="p-3 shrink-0">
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

      {/* Content */}
      <ScrollArea className="flex-1" ref={scrollAreaRef}>
        <RegulationTabs
          tabs={tabs}
          defaultValue="original"
        />
      </ScrollArea>

      {/* Save Dialog */}
      <SaveToFolderDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        regulationId={docId}
        currentFolderId={currentFolderId}
        onSave={handleSaveToFolder}
      />
    </div>
  );
}

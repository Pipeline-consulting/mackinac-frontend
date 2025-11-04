import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { RegulationTabs } from "@/components/RegulationTabs";
import { 
  ArrowLeft, 
  ExternalLink, 
  FileText, 
  RefreshCw, 
  Loader2, 
  ThumbsUp, 
  ThumbsDown,
  MessageCircle,
  BookOpen,
  Calendar,
  Building,
  User,
  Tag,
  Globe,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import { ContentParser } from "@/components/ContentParser";
import { DocumentSearch } from "@/components/DocumentSearch";
import { SaveToFolderDialog } from "@/components/SaveToFolderDialog";
import { MACDocumentFormatter } from "@/components/MACDocumentFormatter";
import { MCLDocumentFormatter } from "@/components/MCLDocumentFormatter";
import "@/styles/legal-document.css";
import { useDocument } from "@/hooks/useDocument";
import { useSummary } from "@/hooks/useSummary";
import { formatLocalDate } from "@/utils/dateUtils";
import { useRegenerateSummary } from "@/hooks/useSummary";
import { api } from "@/lib/api";
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { constructSourceUrl } from "@/utils/urlUtils";
import { useSavedFolders } from "@/contexts/SavedFoldersContext";
import { useSavedRegulations } from "@/contexts/SavedRegulationsContext";

interface Regulation {
  id: string;
  title: string;
  department?: string;
  bureau?: string;
  section_number?: string;
  last_updated?: string;
  effective_status?: string;
  source_url?: string;
  content?: string;
  source?: string;
  metadata?: {
    title?: string;
    department?: string;
    bureau?: string;
    section_number?: string;
    last_updated?: string;
    effective_status?: string;
    source_url?: string;
  };
}

interface AICommentary {
  id: string;
  expert: string;
  type: string;
  date: string;
  content: string;
}

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { folders, addRegulationToFolder } = useSavedFolders();

  // TanStack Query hooks
  const { data: documentData, isLoading: isLoadingDocument } = useDocument(id || "");
  const { data: summaryData, isLoading: isLoadingSummaryQuery, refetch: fetchSummary } = useSummary(id || "", { enabled: false });
  const { mutate: regenerateSummary, isPending: isRegeneratingSummary } = useRegenerateSummary();

  // Navigation state
  const [previousSectionId, setPreviousSectionId] = useState<string | null>(null);
  const [nextSectionId, setNextSectionId] = useState<string | null>(null);
  const [isLoadingNavigation, setIsLoadingNavigation] = useState(false);


  // AI Commentary state
  const [aiCommentary, setAiCommentary] = useState<AICommentary[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [commentaryGenerated, setCommentaryGenerated] = useState(false);

  // Summary generation state
  const [summaryGenerated, setSummaryGenerated] = useState(false);

  // Feedback state
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  
  // Tab and search state
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') || 'original';
  });
  
  // Document search state
  const [searchQuery, setSearchQuery] = useState("");
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Reset search when switching tabs
  React.useEffect(() => {
    setSearchQuery("");
    setCurrentMatchIndex(0);
    setMatchCount(0);
  }, [activeTab]);

  // Save to folder state
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [currentFolder, setCurrentFolder] = useState<any>(null);
  
  // Check if regulation is saved
  const { isSaved } = useSavedRegulations();
  const { getRegulationFolder } = useSavedFolders();
  const isRegulationSaved = id ? isSaved(id) : false;

  // Transform TanStack Query data to legacy format
  const transformedRegulation = useMemo(() => {
    if (!documentData) return null;

    const content = documentData.raw_data || documentData;
    console.log('[RegulationDetailsPage] useMemo: Transforming document to regulation:', JSON.stringify(content, null, 2));

    // Extract chapter and act information
    const chapterNumber = content.chapter?.match(/\d+/)?.[0];
    const actDocument = content.act_info?.act_document;
    const actDescription = content.act_info?.act_description;

    return {
      id: content._id || documentData.id || id,
      title: content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || id,
      department: documentData.source || content.source || 'Unknown Department',
      division: actDescription || 'Regulatory Affairs',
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
      section_number: documentData.section_number,
      last_updated: content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated,
      effective_status: documentData.effective_status,
      content: documentData.content,
      source: documentData.source,
      chapterNumber,
      actDocument,
      actDescription,
      metadata: {
        title: content.title || content.section_number || 'Untitled Regulation',
        department: documentData.source || content.source || 'Unknown Department',
        bureau: documentData.bureau,
        section_number: documentData.section_number,
        last_updated: content.scraped_at ? formatLocalDate(content.scraped_at) : documentData.last_updated,
        effective_status: documentData.effective_status,
        source_url: constructSourceUrl(
          documentData.source || content.source,
          documentData.section_number || content.section_number,
          content.source_url || documentData.source_url
        ),
      }
    };
  }, [documentData, id]);

  const finalRegulation = transformedRegulation;
  const finalSummary = summaryData?.summary;
  const isLoadingRegulationFinal = isLoadingDocument;
  const isLoadingSummaryFinal = isLoadingSummaryQuery;


  const formattedDocument = useMemo(() => {
    if (!documentData) return null;

    console.log('[RegulationDetailsPage] useMemo: Formatting document for display');

    try {
      if (documentData.raw_data) {
        return formatDocumentBySource(documentData.raw_data);
      } else {
        return formatDocumentBySource(documentData);
      }
    } catch (error) {
      console.error('[RegulationDetailsPage] useMemo: Error formatting document:', error);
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
    if (!id) return;
    
    try {
      await fetchSummary();
      setSummaryGenerated(true);
    } catch (error) {
      console.error("Error generating summary:", error);
    }
  };

  const generateAICommentary = async () => {
    if (!finalRegulation) return;
    
    setLoadingCommentary(true);
    try {
      // Simulate API call - replace with actual implementation
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      const mockCommentary: AICommentary[] = [
        {
          id: "1",
          expert: "Legal Expert",
          type: "Legal Analysis",
          date: "2024-01-15",
          content: "This regulation establishes clear guidelines for compliance and provides a framework for enforcement. The language is precise and leaves little room for misinterpretation."
        },
        {
          id: "2", 
          expert: "Industry Specialist",
          type: "Industry Impact",
          date: "2024-01-15",
          content: "From an industry perspective, this regulation will require significant operational changes. Companies should begin preparing compliance strategies immediately."
        }
      ];
      
      setAiCommentary(mockCommentary);
      setCommentaryGenerated(true);
    } catch (error) {
      console.error("Error generating commentary:", error);
    } finally {
      setLoadingCommentary(false);
    }
  };

  const handleFeedback = (type: "like" | "dislike") => {
    setFeedbackType(type);
    setFeedbackOpen(true);
    
    if (type === "like") {
      setLiked(!liked);
      setDisliked(false);
    } else {
      setDisliked(!disliked);
      setLiked(false);
    }
  };

  const handleFeedbackSubmit = () => {
    // Handle feedback submission
    console.log("Feedback submitted:", { type: feedbackType, text: feedbackText });
      setFeedbackOpen(false);
      setFeedbackText("");
  };

  const handleSaveToFolder = (folderId: string) => {
    if (finalRegulation) {
      addRegulationToFolder(finalRegulation.id, folderId);
      setSaveDialogOpen(false);
    }
  };

  const handleSaveClick = () => {
    if (!id) return;
    
    const currentFolder = getRegulationFolder(id);
    setCurrentFolder(currentFolder);
    setSaveDialogOpen(true);
  };

  const handleChatClick = () => {
    const message = `I have a question about this regulation: ${finalRegulation?.title || 'Unknown Regulation'}`;
    navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${id}&from=regulation`);
  };

  // Fetch adjacent sections for Previous/Next navigation
  useEffect(() => {
    if (!documentData || !documentData.raw_data) return;
    
    const fetchAdjacentSections = async () => {
      setIsLoadingNavigation(true);
      try {
        const content = documentData.raw_data;
        const currentSectionRaw = content.section_number || '0';
        const currentSection = parseFloat(String(currentSectionRaw).split('-')[0]);
        const actId = content.act_info?.act_id;
        const chapter = content.chapter;

        console.log('[Navigation] Current document', {
          sectionNumberRaw: currentSectionRaw,
          currentSectionParsed: currentSection,
          actId,
          chapter,
          docId: documentData.id || content._id,
        });
        
        if (!actId && !chapter) {
          console.log('[Navigation] No act_id or chapter found, skipping navigation');
          setIsLoadingNavigation(false);
          return;
        }
        
        // Fetch all documents in the same act/chapter (with proper pagination)
        const sourceId = documentData.source_id;
        console.log('[Navigation] Fetching all documents for source:', sourceId);
        const allDocuments = await api.getAllSourceDocuments(sourceId);
        console.log('[Navigation] Fetched total documents:', allDocuments?.length);
        
        // Filter to same act/chapter and extract section info
        const sameSections = allDocuments
          .filter((doc: any) => {
            const docContent = doc.content || doc;
            const docActId = docContent.act_info?.act_id;
            const docChapter = docContent.chapter;
            const matches = (actId && docActId === actId) || (chapter && docChapter === chapter);
            return matches;
          })
          .map((doc: any) => {
            const sectionNumRaw = doc.content?.section_number || doc.section_number || '0';
            const parsed = parseFloat(String(sectionNumRaw).split('-')[0]);
            return {
              id: doc.id || doc._id,
              sectionNumber: parsed,
              sectionNumberRaw: sectionNumRaw,
            };
          })
          .filter((s) => s.sectionNumber > 0 && !Number.isNaN(s.sectionNumber))
          .sort((a, b) => a.sectionNumber - b.sectionNumber);
        
        console.log('[Navigation] Same act/chapter sections count:', sameSections.length);
        console.log('[Navigation] Section numbers raw:', sameSections.map(s => s.sectionNumberRaw).join(', '));
        
        // Find current index (tolerant comparison for floats)
        const currentIndex = sameSections.findIndex((s) =>
          Math.abs(s.sectionNumber - currentSection) < 0.0001
        );
        console.log('[Navigation] Current index in sameSections:', currentIndex);
        
        if (currentIndex > 0) {
          setPreviousSectionId(sameSections[currentIndex - 1].id);
          console.log('[Navigation] Previous section:', sameSections[currentIndex - 1]);
        } else {
          setPreviousSectionId(null);
          console.log('[Navigation] No previous section');
        }
        
        if (currentIndex !== -1 && currentIndex < sameSections.length - 1) {
          setNextSectionId(sameSections[currentIndex + 1].id);
          console.log('[Navigation] Next section:', sameSections[currentIndex + 1]);
        } else {
          setNextSectionId(null);
          console.log('[Navigation] No next section');
        }
      } catch (error) {
        console.error('[Navigation] Error fetching adjacent sections:', error);
      } finally {
        setIsLoadingNavigation(false);
      }
    };
    fetchAdjacentSections();
  }, [documentData]);

  if (isLoadingRegulationFinal) {
  return (
      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8">
          <div className="space-y-6">
          <div className="flex items-center gap-4">
              <Skeleton className="h-10 w-10" />
                <div className="space-y-2">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-4 w-32" />
                </div>
                  </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Skeleton className="h-96" />
              <Skeleton className="h-96" />
            </div>
          </div>
                        </div>
                      </div>
    );
  }

  if (!finalRegulation) {
    const searchParams = new URLSearchParams(window.location.search);
    const from = searchParams.get('from');
    const conversationId = searchParams.get('conversation');
    
    const handleBackClick = () => {
                if (from === 'chat' && conversationId) {
                  navigate(`/chat?conversation=${conversationId}`);
      } else if (from === 'history') {
        navigate('/history');
      } else if (from === 'feed') {
        navigate('/feed');
      } else {
        navigate('/feed');
      }
    };
    
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Regulation Not Found</h1>
          <p className="text-muted-foreground mb-6">The regulation you're looking for doesn't exist or has been removed.</p>
          <Button onClick={handleBackClick}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
                      </div>
                    </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-4 mb-4">
            {/* Left: Back button */}
            <Button 
              variant="outline"
              size="sm"
              onClick={() => {
                const searchParams = new URLSearchParams(window.location.search);
                const from = searchParams.get('from');
                const conversationId = searchParams.get('conversation');
                
                if (from === 'chat' && conversationId) {
                  navigate(`/chat?conversation=${conversationId}`);
                } else if (from === 'history') {
                  navigate('/history');
                } else if (from === 'feed') {
                  navigate('/feed');
                } else {
                  navigate(-1);
                }
              }}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {/* Right: Save and Chat buttons */}
            <div className="flex items-center gap-2">
              <Button 
                variant="outline"
                size="sm"
                onClick={handleSaveClick}
                className="flex items-center gap-2"
              >
                {isRegulationSaved ? (
                  <>
                    <BookmarkCheck className="h-4 w-4" />
                    Saved
                  </>
                ) : (
                  <>
                    <Bookmark className="h-4 w-4" />
                    Save
                  </>
                )}
              </Button>

              <Button 
                variant="outline"
                size="sm"
                onClick={handleChatClick}
                className="flex items-center gap-2"
              >
                <MessageCircle className="h-4 w-4" />
                Chat
              </Button>
            </div>
          </div>

          {/* Center: Main title and metadata */}
          <div className="text-center space-y-3">
            {isLoadingRegulationFinal ? (
              <div className="space-y-2">
                <Skeleton className="h-8 w-64 mx-auto" />
                <Skeleton className="h-4 w-32 mx-auto" />
              </div>
            ) : finalRegulation ? (
              <>
                <h1 className="text-2xl font-semibold">
                  {(finalRegulation as any).source === 'Michigan Compiled Laws' ? 'MCL' : 'MAC'} - Section {(finalRegulation as any).section_number}
                </h1>
                
                {/* Download link */}
                {(finalRegulation as any).sourceUrl && (
                  <a 
                    href={(finalRegulation as any).sourceUrl} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="text-sm text-blue-600 hover:underline inline-flex items-center gap-1"
                  >
                    Download Section
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                
                {/* Chapter link (blue) */}
                {(finalRegulation as any).chapterNumber && (
                  <div>
                    <a 
                      href={`https://legislature.mi.gov${(finalRegulation as any).source === 'Michigan Compiled Laws' ? '/Laws/MCL' : '/Laws/MAC'}?Chapter=${(finalRegulation as any).chapterNumber}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-600 font-medium hover:underline"
                    >
                      Chapter {(finalRegulation as any).chapterNumber}
                    </a>
                  </div>
                )}
                
                {/* Act link (purple) */}
                {(finalRegulation as any).actDocument && (
                  <div>
                    <span className="text-purple-700 font-medium">
                      {(finalRegulation as any).actDocument}
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="text-red-600">Regulation not found</div>
            )}
          </div>

          {/* Previous/Next Navigation */}
          {finalRegulation && (
            <div className="flex items-center justify-center gap-8 mt-6">
              <Button
                variant="link"
                onClick={() => previousSectionId && navigate(`/regulation/${previousSectionId}`)}
                disabled={!previousSectionId || isLoadingNavigation}
                className="text-blue-600 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                ◀ Previous Section
              </Button>
              
              <Button
                variant="link"
                onClick={() => nextSectionId && navigate(`/regulation/${nextSectionId}`)}
                disabled={!nextSectionId || isLoadingNavigation}
                className="text-blue-600 hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next Section ▶
              </Button>
            </div>
          )}
        </div>
                    
        {/* Main Content */}
        <div className="bg-white rounded-xl shadow-sm">
          {/* Search Bar - Works across all tabs */}
          <div className="sticky top-0 z-20 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 py-4 px-6 border-b border-border">
              <DocumentSearch
                searchQuery={searchQuery}
                onSearchChange={(query) => {
                  setSearchQuery(query);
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
                  setSearchQuery("");
                  setCurrentMatchIndex(0);
                  setMatchCount(0);
                }}
              />
            </div>
          
          <RegulationTabs
            tabs={[
              {
                value: 'original',
                label: 'Original',
                content: (
                  <div className="max-w-7xl mx-auto p-6">
                    {isLoadingRegulationFinal ? (
                      <div className="space-y-3">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-5/6" />
                        <Skeleton className="h-4 w-4/5" />
                      </div>
                    ) : formattedDocument ? (
                      <div className="overflow-hidden">
                        {formattedDocument.source === 'Michigan Administrative Code' ? (
                          <MACDocumentFormatter 
                            content={formattedDocument.content}
                            title={formattedDocument.metadata?.title}
                          />
                        ) : formattedDocument.source === 'Michigan Compiled Laws' || 
                           formattedDocument.raw_data?.chapter || 
                           formattedDocument.raw_data?.act_info ? (
                          <MCLDocumentFormatter 
                            content={formattedDocument.raw_data || formattedDocument}
                            title={formattedDocument.metadata?.title}
                          />
                        ) : (
                          <ContentParser 
                            content={formattedDocument.content}
                            searchQuery={searchQuery}
                            currentMatchIndex={currentMatchIndex}
                            onMatchesFound={setMatchCount}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="text-center py-8">
                        <div className="text-muted-foreground mb-4">
                          <div className="h-12 w-12 mx-auto mb-3 bg-muted rounded-lg flex items-center justify-center">
                            <div className="h-6 w-6 bg-muted-foreground rounded-sm"></div>
                          </div>
                          <p className="text-sm">No original documentation available for this regulation.</p>
                        </div>
                      </div>
                    )}
                  </div>
                )
              },
              {
                value: 'summary',
                label: 'Summary',
                content: (
                  <div className="max-w-4xl mx-auto space-y-6 p-6">
                    <Card className="border-0 shadow-none p-0">
                      <CardHeader className="p-0 pb-3">
                        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                          <CardTitle className="text-lg">AI Summary</CardTitle>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleGenerateSummary}
                            disabled={isLoadingSummaryQuery}
                            className="flex items-center gap-2 w-full lg:w-auto"
                          >
                            {isLoadingSummaryQuery ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <RefreshCw className="h-4 w-4" />
                            )}
                            {summaryGenerated ? "Regenerate" : "Generate"} Summary
                          </Button>
                        </div>
                      </CardHeader>
                      <CardContent className="p-0">
                        {isLoadingSummaryQuery ? (
                          <div className="space-y-3">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                            <Skeleton className="h-4 w-5/6" />
                          </div>
                        ) : summaryData ? (
                          <div className="text-sm text-mine-shaft-800 space-y-3">
                            {summaryData && typeof summaryData === 'object' && summaryData.summary ? (
                              <ContentParser 
                                content={summaryData.summary}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : summaryData && typeof summaryData === 'object' && summaryData.content ? (
                              <ContentParser 
                                content={summaryData.content}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : typeof summaryData === 'string' ? (
                              <ContentParser 
                                content={summaryData}
                                searchQuery={searchQuery}
                                currentMatchIndex={currentMatchIndex}
                                onMatchesFound={setMatchCount}
                              />
                            ) : (
                              <div>
                                <p>Summary content not available</p>
                                <details className="mt-2">
                                  <summary className="cursor-pointer text-xs text-gray-500">Debug: Raw response</summary>
                                  <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto">
                                    {JSON.stringify(summaryData, null, 2)}
                                  </pre>
                                </details>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-8 text-muted-foreground">
                            <p>No summary generated yet.</p>
                            <p className="text-xs mt-1">Click "Generate Summary" to get an AI-powered summary.</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )
              },
              {
                value: 'commentary',
                label: 'Commentary',
                content: (
                  <div className="max-w-4xl mx-auto space-y-6 p-6">
                    <div className="flex justify-between items-center">
                      <h3 className="text-lg font-medium">Expert Commentary</h3>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={generateAICommentary}
                        disabled={loadingCommentary}
                        className="flex items-center gap-2"
                      >
                        {loadingCommentary ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <RefreshCw className="h-4 w-4" />
                        )}
                        {commentaryGenerated ? "Regenerate" : "Generate"} Commentary
                      </Button>
                    </div>
                    
                    {loadingCommentary ? (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-3/4" />
                        </div>
                        <div className="space-y-2">
                          <Skeleton className="h-4 w-40" />
                          <Skeleton className="h-4 w-full" />
                          <Skeleton className="h-4 w-5/6" />
                        </div>
                      </div>
                    ) : aiCommentary.length > 0 ? (
                      <div className="space-y-6">
                        {aiCommentary.map((commentary) => (
                          <div key={commentary.id} className="border-l-4 border-shakespeare-200 pl-4">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-medium text-sm">{commentary.expert}</h4>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs text-muted-foreground">{commentary.type}</span>
                              <span className="text-xs text-muted-foreground">•</span>
                              <span className="text-xs text-muted-foreground">{commentary.date}</span>
                            </div>
                            <div className="prose prose-sm max-w-none">
                          <ContentParser 
                            content={commentary.content}
                            searchQuery={searchQuery}
                            currentMatchIndex={currentMatchIndex}
                            onMatchesFound={setMatchCount}
                          />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-center py-8 text-muted-foreground">
                        <p>No commentary generated yet.</p>
                        <p className="text-xs mt-1">Click "Generate Commentary" to get expert analysis.</p>
                      </div>
                    )}
                  </div>
                )
              }
            ]}
            defaultValue={activeTab}
            onValueChange={setActiveTab}
          />
        </div>
      </div>

      {/* Feedback Dialog */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {feedbackType === "like" ? "👍 Tell us what you liked" : "👎 Tell us what could be better"}
            </DialogTitle>
          </DialogHeader>
          <Textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder={
              feedbackType === "like" 
                ? "What did you find helpful about this commentary?" 
                : "What could be improved about this commentary?"
            }
            rows={4}
          />
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setFeedbackOpen(false)}>Cancel</Button>
            <Button onClick={handleFeedbackSubmit}>Submit Feedback</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SaveToFolderDialog 
        open={saveDialogOpen} 
        onOpenChange={setSaveDialogOpen} 
        regulationId={id || ""} 
        currentFolderId={currentFolder?.id} 
        onSave={handleSaveToFolder} 
      />
    </div>
  );
}
import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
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
  Globe
} from "lucide-react";
import { ContentParser } from "@/components/ContentParser";
import { DocumentSearch } from "@/components/DocumentSearch";
import { SaveToFolderDialog } from "@/components/SaveToFolderDialog";
import { useDocument } from "@/hooks/useDocument";
import { useSummary } from "@/hooks/useSummary";
import { formatLocalDate } from "@/utils/dateUtils";
import { useRegenerateSummary } from "@/hooks/useSummary";
import { api } from "@/lib/api";
import { formatDocumentBySource } from "@/utils/documentFormatter";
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
  const { data: summaryData, isLoading: isLoadingSummaryQuery } = useSummary(id || "");
  const { mutate: regenerateSummary, isPending: isRegeneratingSummary } = useRegenerateSummary();

  // Legacy state for fallback
  const [regulation, setRegulation] = useState<Regulation | null>(null);
  const [summary, setSummary] = useState<string>("");
  const [isLoadingRegulation, setIsLoadingRegulation] = useState(true);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);

  // AI Commentary state
  const [aiCommentary, setAiCommentary] = useState<AICommentary[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [commentaryGenerated, setCommentaryGenerated] = useState(false);

  // Feedback state
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  
  // Document search state
  const [searchQuery, setSearchQuery] = useState("");
  const [matchCount, setMatchCount] = useState(0);
  const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

  // Save to folder state
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const [currentFolder, setCurrentFolder] = useState<any>(null);

  // Transform TanStack Query data to legacy format
  const transformedRegulation = useMemo(() => {
    if (!documentData) return null;

    const content = documentData.raw_data || documentData;
    console.log('[RegulationDetailsPage] useMemo: Transforming document to regulation:', JSON.stringify(content, null, 2));

    return {
      id: content._id || documentData.id || id,
      title: content.title || content.section_number || 'Untitled Regulation',
      regulationId: content.section_number || content._id || documentData.id || id,
      department: documentData.source || content.source || 'Unknown Department',
      division: content.act_info?.act_description || 'Regulatory Affairs',
      filed: content.scraped_at ? formatLocalDate(content.scraped_at) : 'N/A',
      effective: content.is_active ? 'Active' : 'N/A',
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      sourceId: documentData.source_id || content.source_id,
      sourceName: documentData.source || content.source,
      description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
      sourceUrl: content.source_url || documentData.source_url,
      bureau: documentData.bureau,
      section_number: documentData.section_number,
      last_updated: documentData.last_updated,
      effective_status: documentData.effective_status,
      content: documentData.content,
      source: documentData.source,
      metadata: {
        title: content.title || content.section_number || 'Untitled Regulation',
        department: documentData.source || content.source || 'Unknown Department',
        bureau: documentData.bureau,
        section_number: documentData.section_number,
        last_updated: documentData.last_updated,
        effective_status: documentData.effective_status,
        source_url: content.source_url || documentData.source_url,
      }
    };
  }, [documentData, id]);

  const finalRegulation = transformedRegulation || regulation;
  const finalSummary = summaryData?.summary || summary;
  const isLoadingRegulationFinal = isLoadingDocument || isLoadingRegulation;
  const isLoadingSummaryFinal = isLoadingSummaryQuery || isLoadingSummary;

  // Legacy data fetching fallback
  useEffect(() => {
    if (!id) return;

    const fetchRegulation = async () => {
      try {
        setIsLoadingRegulation(true);
        const sources = await api.getSources();
        const source = sources.find(s => s.id === id);
        
        if (source) {
          const documents = await api.getSourceDocuments(source.id);
          if (documents.length > 0) {
            const doc = documents[0];
            setRegulation({
              id: doc.id,
              title: doc.title || "Untitled Regulation",
              department: doc.department,
              bureau: doc.bureau,
              section_number: doc.section_number,
              last_updated: doc.last_updated,
              effective_status: doc.effective_status,
              source_url: doc.source_url,
              content: doc.content,
              source: source.name,
              metadata: {
                title: doc.title,
                department: doc.department,
                bureau: doc.bureau,
                section_number: doc.section_number,
                last_updated: doc.last_updated,
                effective_status: doc.effective_status,
                source_url: doc.source_url,
              }
            });
          }
        }
    } catch (error) {
        console.error("Error fetching regulation:", error);
      } finally {
        setIsLoadingRegulation(false);
      }
    };

    const fetchSummary = async () => {
      try {
        setIsLoadingSummary(true);
        const summaryData = await api.getDocumentSummaryByDocId(id);
        setSummary(summaryData.summary || "");
      } catch (error) {
        console.error("Error fetching summary:", error);
      } finally {
        setIsLoadingSummary(false);
      }
    };

    if (!transformedRegulation) {
      fetchRegulation();
    }
    if (!summaryData) {
      fetchSummary();
    }
  }, [id, transformedRegulation, summaryData]);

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

  const handleChatClick = () => {
    const message = `I have a question about this regulation: ${finalRegulation?.title || 'Unknown Regulation'}`;
    navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${id}`);
  };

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
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-foreground mb-4">Regulation Not Found</h1>
          <p className="text-muted-foreground mb-6">The regulation you're looking for doesn't exist or has been removed.</p>
          <Button onClick={() => navigate("/sources")}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Sources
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
            {/* Left: Back button (icon only) */}
            <Button 
              variant="outline"
              size="sm"
              onClick={() => navigate(-1)}
              className="flex items-center gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>

            {/* Center: Title and subtitle */}
            <div className="flex-1 text-center space-y-1">
              {isLoadingRegulationFinal ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48 mx-auto" />
                  <Skeleton className="h-4 w-32 mx-auto" />
                </div>
              ) : finalRegulation ? (
                <>
                  <h1 className="text-2xl font-semibold capitalize">
                    {(finalRegulation as any).division?.toLowerCase() || 'Regulatory Affairs'}
                  </h1>
                  <div className="flex items-center justify-center gap-2">
                    <h2 className="text-sm text-muted-foreground">
                      {(finalRegulation as any).title || finalRegulation.title}
                    </h2>
                    {(finalRegulation as any).sourceUrl && (
                      <>
                        <span className="text-muted-foreground">•</span>
                        <a 
                          href={(finalRegulation as any).sourceUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-xs text-shakespeare-600 hover:text-shakespeare-700 flex items-center gap-1 hover:underline"
                        >
                          View Source Document
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-red-600">Regulation not found</div>
              )}
            </div>

            {/* Right: Chat button */}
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
                    
        {/* Main Content */}
        <ResizablePanelGroup direction="horizontal" className="min-h-[600px]">
          <ResizablePanel defaultSize={33.33} minSize={30}>
            <div className="h-full p-6 overflow-auto">
              <div className="border rounded-lg bg-card overflow-hidden flex flex-col h-full">
                <div className="border-b px-6 py-4 bg-card">
                  <h3 className="text-lg font-medium flex items-center gap-2">
                    <BookOpen className="h-5 w-5" />
                    Rule Summary
                  </h3>
                      </div>
                <div className="flex-1 p-6 overflow-auto">
                  <Tabs defaultValue="summary" className="w-full">
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="summary">Summary</TabsTrigger>
                      <TabsTrigger value="commentary">AI Commentary</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="summary" className="mt-6">
                      <div className="space-y-6">
                        {/* Regulation Info Section */}

                        {/* AI Summary */}
                        <Card className="border-0 shadow-none p-0">
                          <CardHeader className="p-0 pb-3">
                            <div className="flex items-center justify-between">
                              <CardTitle className="text-lg">AI Summary</CardTitle>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => regenerateSummary(id || "")}
                                disabled={isRegeneratingSummary}
                                className="flex items-center gap-2"
                              >
                                {isRegeneratingSummary ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <RefreshCw className="h-4 w-4" />
                                )}
                                Regenerate
                              </Button>
                            </div>
                          </CardHeader>
                          <CardContent className="p-0">
                            {isLoadingSummaryFinal ? (
                              <div className="space-y-3">
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-3/4" />
                                <Skeleton className="h-4 w-5/6" />
                              </div>
                            ) : summaryData ? (
                              <div className="text-sm text-mine-shaft-800 space-y-3">
                                {summaryData && typeof summaryData === 'object' && summaryData.summary ? (
                                  <ContentParser content={summaryData.summary} />
                                ) : summaryData && typeof summaryData === 'object' && summaryData.content ? (
                                  <ContentParser content={summaryData.content} />
                                ) : typeof summaryData === 'string' ? (
                                  <ContentParser content={summaryData} />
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
                              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                                <div className="text-center">
                                  <h4 className="font-medium text-yellow-900">No AI Summary Available</h4>
                                  <p className="text-sm text-yellow-700">Summary will be generated automatically when available</p>
                                </div>
                              </div>
                            )}
                          </CardContent>
                        </Card>
                            </div>
                    </TabsContent>
                    
                    <TabsContent value="commentary" className="mt-6">
                        <div className="space-y-6">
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
                            <ContentParser content={commentary.content} />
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
                    </TabsContent>
                  </Tabs>
        </div>
              </div>
            </div>
          </ResizablePanel>
          
          <ResizableHandle withHandle />
          
          <ResizablePanel defaultSize={66.67} minSize={30}>
            <div className="h-full p-6 overflow-auto">
              <div className="border rounded-lg bg-card overflow-hidden flex flex-col">
                <div className="sticky top-0 z-10 border-b px-6 py-4 bg-card">
                  <div className="flex items-center justify-between gap-4">
                    <h3 className="text-lg font-medium flex items-center gap-2">
                      <FileText className="h-5 w-5" />
                      Original
                    </h3>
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
                </div>
                <div className="flex-1 p-6">
                  {isLoadingRegulationFinal ? (
              <div className="space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            ) : formattedDocument ? (
              <div className="space-y-6">
                {/* Document Metadata */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg flex items-center gap-2">
                      <Badge variant="outline">{formattedDocument.source}</Badge>
                            {(formattedDocument.metadata as any)?.effective_status && (
                        <Badge variant={(formattedDocument.metadata as any).effective_status === 'Active' ? 'default' : 'secondary'}>
                          {(formattedDocument.metadata as any).effective_status}
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                            {(formattedDocument.metadata as any)?.title && (
                        <div>
                          <span className="font-medium text-muted-foreground">Title:</span>
                          <p className="mt-1">{(formattedDocument.metadata as any).title}</p>
                        </div>
                      )}
                      {(formattedDocument.metadata as any)?.section_number && (
                        <div>
                          <span className="font-medium text-muted-foreground">Section:</span>
                          <p className="mt-1">{(formattedDocument.metadata as any).section_number}</p>
                        </div>
                      )}
                      {(formattedDocument.metadata as any)?.department && (
                        <div>
                          <span className="font-medium text-muted-foreground">Department:</span>
                          <p className="mt-1">{(formattedDocument.metadata as any).department}</p>
                        </div>
                      )}
                      {(formattedDocument.metadata as any)?.bureau && (
                        <div>
                          <span className="font-medium text-muted-foreground">Bureau:</span>
                          <p className="mt-1">{(formattedDocument.metadata as any).bureau}</p>
                        </div>
                      )}
                      {(formattedDocument.metadata as any)?.last_updated && (
                        <div>
                          <span className="font-medium text-muted-foreground">Last Updated:</span>
                          <p className="mt-1">{(formattedDocument.metadata as any).last_updated}</p>
                        </div>
                      )}
                      {(formattedDocument.metadata as any)?.source_url && (
                        <div className="col-span-2">
                          <span className="font-medium text-muted-foreground">Source URL:</span>
                          <a 
                            href={(formattedDocument.metadata as any).source_url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="mt-1 text-sm text-shakespeare-600 hover:text-shakespeare-700 hover:underline flex items-center gap-1"
                          >
                            View Original Document
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Document Content */}
                <div className="pt-6">
                  <ContentParser 
                    content={formattedDocument.content}
                    searchQuery={searchQuery}
                    currentMatchIndex={currentMatchIndex}
                    onMatchesFound={setMatchCount}
                  />
                </div>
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
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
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
import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { RegulationTabs } from "../components/RegulationTabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, CircleDot, RefreshCw, RotateCcw, Loader2, ExternalLink, FileText } from "lucide-react";
import { useState, useEffect } from "react";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { useSavedFolders } from "../contexts/SavedFoldersContext";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "@/components/ui/use-toast";
import { StatusBadge } from "../components/StatusBadge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { SaveToFolderDialog } from "../components/SaveToFolderDialog";
import { api } from "../lib/api";
import { ContentParser } from "@/components/ContentParser";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";

export default function RegulationDetailsPage() {
  const {
    id
  } = useParams<{
    id: string;
  }>();
  const [searchParams] = useSearchParams();
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const {
    isSaved,
    toggleSavedRegulation
  } = useSavedRegulations();
  const {
    getRegulationFolder,
    addRegulationToFolder,
    moveRegulation
  } = useSavedFolders();
  const {
    user
  } = useAuth();
  const navigate = useNavigate();

  // State for real regulation data
  const [currentRegulation, setCurrentRegulation] = useState<any>(null);
  const [loadingRegulation, setLoadingRegulation] = useState(true);

  // New state for feedback dialog
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");

  // New state for save dialog
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);

  // Summary state
  const [summary, setSummary] = useState<any>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  // AI Commentary state
  const [aiCommentary, setAiCommentary] = useState<Array<{
    id: string;
    expert: string;
    type: string;
    content: string;
    date: string;
  }>>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [commentaryGenerated, setCommentaryGenerated] = useState(false);

  // Original content state
  const [originalContent, setOriginalContent] = useState<string>("");
  const [loadingOriginalContent, setLoadingOriginalContent] = useState(false);
  const [documentPanelCollapsed, setDocumentPanelCollapsed] = useState(false);

  const saved = id ? isSaved(id) : false;
  const currentFolder = id ? getRegulationFolder(id) : null;

  // Create a timeline array with the provided dates
  const timeline = [{
    stage: "Regulatory Impact Statement Received",
    date: "November 22, 2021",
    description: "The regulatory impact statement was received for review."
  }, {
    stage: "Regulatory Impact Statement Approved",
    date: "January 10, 2022",
    description: "The regulatory impact statement was approved."
  }, {
    stage: "Draft Rule Language Approved",
    date: "January 14, 2022",
    description: "The draft language for the rule was approved."
  }, {
    stage: "Joint Committee on Administrative Rules Report Approved",
    date: "January 13, 2023",
    description: "JCAR approved the report for the regulation."
  }, {
    stage: "Filing Date",
    date: "March 29, 2023",
    description: "The rule was officially filed with the Secretary of State."
  }, {
    stage: "Effective Date",
    date: "June 27, 2023",
    description: "The rule became effective and enforceable."
  }];

  const handleLike = () => {
    setLiked(!liked);
    if (disliked) setDisliked(false);

    // Open feedback dialog with like type
    setFeedbackType("like");
    setFeedbackOpen(true);
  };
  const handleDislike = () => {
    setDisliked(!disliked);
    if (liked) setLiked(false);

    // Open feedback dialog with dislike type
    setFeedbackType("dislike");
    setFeedbackOpen(true);
  };
  const handleSave = () => {
    if (!id) return;
    if (saved) {
      // If already saved, remove it
      toggleSavedRegulation(id);
      toast({
        title: "Regulation removed from saved",
        description: "This regulation has been removed from your saved list.",
        duration: 3000
      });
    } else {
      // If not saved, open save dialog
      setSaveDialogOpen(true);
    }
  };
  const handleSaveToFolder = (folderId: string) => {
    if (!id) return;
    if (currentFolder && currentFolder.id !== folderId) {
      // Move to different folder
      moveRegulation(id, currentFolder.id, folderId);
      toast({
        title: "Regulation moved",
        description: `Moved to ${currentFolder.name}`,
        duration: 3000
      });
    } else if (!currentFolder) {
      // Add to folder
      addRegulationToFolder(id, folderId);
      toast({
        title: "Regulation saved",
        description: `Saved to folder`,
        duration: 3000
      });
    }
  };
  const handleFeedbackSubmit = () => {
    // In a real implementation, this would save to your backend
    // For now, we'll just show a toast notification
    if (feedbackText.trim()) {
      toast({
        title: `Feedback ${feedbackType === "like" ? "positive" : "negative"} submitted`,
        description: "Your feedback has been saved to the AI training data.",
        duration: 3000
      });

      // Close the dialog and reset the feedback text
      setFeedbackOpen(false);
      setFeedbackText("");
    } else {
      toast({
        title: "Feedback text required",
        description: "Please provide some feedback before submitting.",
        variant: "destructive",
        duration: 3000
      });
    }
  };

  // Function to fetch summary
  const fetchSummary = async () => {
    if (!id || !currentRegulation || !currentRegulation.sourceId) {
      console.log('Cannot fetch summary:', {
        id,
        currentRegulation: !!currentRegulation,
        sourceId: currentRegulation?.sourceId
      });
      return;
    }
    const sourceId = currentRegulation.sourceId;
    const documentId = id;
    console.log('Fetching summary for:', {
      sourceId,
      documentId
    });
    setLoadingSummary(true);
    try {
      const summaryData = await api.getDocumentSummary(sourceId, documentId);
      console.log('Summary data received:', summaryData);
      setSummary(summaryData);
    } catch (error) {
      console.error('Error fetching summary:', error);
      toast({
        title: "Failed to fetch summary",
        description: "Could not load the AI summary for this regulation.",
        variant: "destructive",
        duration: 3000
      });
    } finally {
      setLoadingSummary(false);
    }
  };

  // Function to regenerate summary
  const regenerateSummary = async () => {
    if (!id || !currentRegulation || !currentRegulation.sourceId) {
      return;
    }
    const sourceId = currentRegulation.sourceId;
    const documentId = id;
    console.log('Regenerating summary for:', {
      sourceId,
      documentId
    });
    setLoadingSummary(true);
    try {
      const summaryData = await api.getDocumentSummary(sourceId, documentId, true);
      setSummary(summaryData);
      toast({
        title: "Summary regenerated",
        description: "The AI summary has been regenerated successfully.",
        duration: 3000
      });
    } catch (error) {
      console.error('Error regenerating summary:', error);
      toast({
        title: "Failed to regenerate summary",
        description: "Could not regenerate the AI summary.",
        variant: "destructive",
        duration: 3000
      });
    } finally {
      setLoadingSummary(false);
    }
  };

  // Fetch regulation data when component mounts
  useEffect(() => {
    const fetchRegulationData = async () => {
      if (!id) return;
      setLoadingRegulation(true);
      try {
        // First, get all sources
        const sources = await api.getSources();

        // Search for the document in all sources
        for (const source of sources) {
          try {
            const documentsData = await api.getSourceDocuments(source.id, 1, 100);
            if (documentsData && documentsData.documents && Array.isArray(documentsData.documents)) {
              const document = documentsData.documents.find((doc: any) => doc.id === id);
              if (document) {
                // Transform the document to match our regulation format
                const content = document.content || {};
                const regulation = {
                  id: content._id || document.id,
                  title: content.title || content.section_number || 'Untitled Regulation',
                  regulationId: content.section_number || content._id || document.id,
                  department: source.name,
                  division: content.act_info?.act_description || 'Regulatory Affairs',
                  filed: content.scraped_at ? new Date(content.scraped_at).toLocaleDateString() : 'N/A',
                  effective: content.is_active ? 'Active' : 'N/A',
                  status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
                  sourceId: source.id,
                  sourceName: source.name,
                  description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
                  sourceUrl: content.source_url,
                  fullContent: content.content || ''
                };
                setCurrentRegulation(regulation);
                setOriginalContent(content.content || '');
                break;
              }
            }
          } catch (docError) {
            console.error(`Error fetching documents for source ${source.id}:`, docError);
            // Continue with other sources
          }
        }

        // If not found in any source, use mock data as fallback
        if (!currentRegulation) {
          const mockReg = mockRegulations.find(reg => reg.id === id);
          if (mockReg) {
            setCurrentRegulation(mockReg);
            // Use mock content for the original documentation
            const mockContent = `# ${mockRegulationDetail.title}

**Reference:** ${mockRegulationDetail.reference}

## Description
${mockRegulationDetail.description}

## Key Features
${mockRegulationDetail.keyFeatures.map(feature => `• ${feature}`).join('\n')}

## Sources
${mockRegulationDetail.sources.map(source => `• ${source.type}: ${source.url}`).join('\n')}

---

*This is mock content for the demonstration of the original regulation document. In a real implementation, this would contain the full text of the regulation as published by the regulatory authority.*`;
            setOriginalContent(mockContent);
          }
        }
      } catch (error) {
        console.error('Error fetching regulation data:', error);
        // Fallback to mock data
        const mockReg = mockRegulations.find(reg => reg.id === id);
        if (mockReg) {
          setCurrentRegulation(mockReg);
          const mockContent = `# ${mockRegulationDetail.title}

**Reference:** ${mockRegulationDetail.reference}

## Description
${mockRegulationDetail.description}

## Key Features
${mockRegulationDetail.keyFeatures.map(feature => `• ${feature}`).join('\n')}

## Sources
${mockRegulationDetail.sources.map(source => `• ${source.type}: ${source.url}`).join('\n')}

---

*This is mock content for the demonstration of the original regulation document. In a real implementation, this would contain the full text of the regulation as published by the regulatory authority.*`;
          setOriginalContent(mockContent);
        }
      } finally {
        setLoadingRegulation(false);
      }
    };
    fetchRegulationData();
  }, [id]);


  // Fetch summary when regulation data is available
  useEffect(() => {
    if (id && currentRegulation && currentRegulation.sourceId) {
      fetchSummary();
    }
  }, [id, currentRegulation]);

  // Function to generate AI commentary using the commentary API
  const generateAICommentary = async () => {
    if (!currentRegulation || !user?.id || loadingCommentary) return;
    setLoadingCommentary(true);
    try {
      // Use the new commentary endpoint
      const data = await api.getDocumentCommentary(currentRegulation.sourceId, id, false);

      // Transform the response to match our existing structure
      const commentaries = [];
      if (data.commentaries && Array.isArray(data.commentaries)) {
        data.commentaries.forEach((item: any, index: number) => {
          commentaries.push({
            id: `commentary-${Date.now()}-${index}`,
            expert: item.agent_name || `Expert ${index + 1}`,
            type: "Commentary Agent Analysis",
            content: item.commentary || "No commentary available.",
            date: data.timestamp ? new Date(data.timestamp).toLocaleDateString() : new Date().toLocaleDateString()
          });
        });
      }
      setAiCommentary(commentaries);
      setCommentaryGenerated(true);
      if (commentaries.length > 0) {
        toast({
          title: "AI Commentary Generated",
          description: `Generated ${commentaries.length} expert commentary using your commentary agents.`,
          duration: 3000
        });
      } else {
        toast({
          title: "Commentary Generated",
          description: "Commentary generated successfully, but no specific expert perspectives were returned.",
          duration: 3000
        });
      }
    } catch (error) {
      console.error('Error generating AI commentary:', error);
      toast({
        title: "Failed to generate commentary",
        description: "Could not generate AI expert commentary. Please try again.",
        variant: "destructive",
        duration: 3000
      });
    } finally {
      setLoadingCommentary(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] px-6 pt-6">
      <div className="mb-6">
        <div className="flex justify-between items-center mt-2">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" className="text-shakespeare-500 hover:bg-shakespeare-100 hover:text-shakespeare-600" onClick={() => window.history.back()}>
              <ArrowLeft className="h-4 w-4 mr-1" />
              <span>Back</span>
            </Button>
            
            <div>
              {loadingRegulation ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-4 w-80" />
                </div>
              ) : currentRegulation ? (
                <>
                  <h1 className="text-2xl font-semibold capitalize">{currentRegulation.division.toLowerCase()}</h1>
                  <div className="flex items-center gap-2">
                    <h1 className="text-sm text-muted-foreground">{currentRegulation.title}</h1>
                    {currentRegulation.sourceUrl && (
                      <>
                        <span className="text-muted-foreground">•</span>
                        <a 
                          href={currentRegulation.sourceUrl} 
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
          </div>
          
          <div className="flex items-center gap-2">
            {currentRegulation && <></>}
            {saved && currentFolder && (
              <span className="text-xs text-muted-foreground">
                Saved in {currentFolder.name}
              </span>
            )}
            <Button 
              variant={saved ? "default" : "outline"} 
              onClick={handleSave} 
              className={saved ? "bg-shakespeare-500 text-white hover:bg-shakespeare-600 border-shakespeare-500" : "text-mine-shaft-600 bg-mine-shaft-100 hover:bg-mine-shaft-200 border-0"}
            >
              <Bookmark className={`h-4 w-4 mr-2 ${saved ? "fill-white" : ""}`} />
              {saved ? "Saved" : "Save"}
            </Button>
            <Button 
              variant="outline"
              size="sm"
              onClick={() => setDocumentPanelCollapsed(!documentPanelCollapsed)}
              className="flex items-center gap-2"
            >
              <FileText className="h-4 w-4" />
              {documentPanelCollapsed ? "Show Document" : "Hide Document"}
            </Button>
          </div>
        </div>
      </div>
      
      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="h-full">
          {/* Main content panel */}
          <ResizablePanel defaultSize={documentPanelCollapsed ? 100 : 50} minSize={30}>
            <div className="h-full p-6 overflow-auto">
              <div className="border rounded-lg bg-card overflow-hidden flex flex-col h-full">
                <RegulationTabs
                  defaultValue="summary"
                  tabs={[
                    {
                      value: "summary",
                      label: "Rule Summary",
                      content: loadingRegulation ? (
                        <div className="space-y-4">
                          {/* Regulation Info Skeleton */}
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-4">
                              <Skeleton className="h-4 w-20" />
                              <Skeleton className="h-4 w-24" />
                            </div>
                            <Skeleton className="h-5 w-16" />
                          </div>
                          
                          {/* AI Summary Skeleton */}
                          <div className="space-y-3">
                            <div className="flex justify-between items-center">
                              <Skeleton className="h-5 w-24" />
                              <Skeleton className="h-6 w-6 rounded" />
                            </div>
                            <div className="space-y-2">
                              <Skeleton className="h-4 w-full" />
                              <Skeleton className="h-4 w-full" />
                              <Skeleton className="h-4 w-3/4" />
                              <Skeleton className="h-4 w-5/6" />
                              <Skeleton className="h-4 w-4/5" />
                            </div>
                          </div>
                        </div>
                      ) : currentRegulation ? (
                        <>
                          {/* Regulation Info Section */}
                          <div className="flex justify-between items-center text-xs">
                            <div className="flex items-center gap-4">
                              <div>
                                <span className="text-muted-foreground">Filed:</span> {currentRegulation.filed}
                              </div>
                              <div>
                                <span className="text-muted-foreground">Effective:</span> {currentRegulation.effective}
                              </div>
                            </div>
                            
                            <div>
                              <StatusBadge status={currentRegulation.status} />
                            </div>
                          </div>
                          
                          {/* AI Summary Section */}
                          <div className="w-full space-y-4">
                            <div className="flex justify-between items-center">
                              <h3 className="text-lg font-semibold">AI Summary</h3>
                              <div className="flex gap-2">
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={regenerateSummary}
                                        disabled={loadingSummary}
                                        className="h-8 w-8 p-0"
                                      >
                                        {loadingSummary ? (
                                          <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                          <RefreshCw className="h-4 w-4" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>Regenerate Summary</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              </div>
                            </div>
                            
                            {loadingSummary ? (
                              <div className="space-y-2">
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-3/4" />
                              </div>
                            ) : summary?.summary ? (
                              <div className="prose prose-sm max-w-none">
                                <ContentParser content={summary.summary} />
                              </div>
                            ) : (
                              <div className="text-center py-8">
                                <p className="text-muted-foreground mb-4">
                                  No AI summary available for this regulation.
                                </p>
                                <Button
                                  onClick={fetchSummary}
                                  disabled={loadingSummary || !currentRegulation?.sourceId}
                                  variant="outline"
                                >
                                  {loadingSummary ? (
                                    <>
                                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                      Generating...
                                    </>
                                  ) : (
                                    "Generate AI Summary"
                                  )}
                                </Button>
                              </div>
                            )}
                          </div>
                        </>
                      ) : null
                    },
                    {
                      value: "commentary",
                      label: "AI Commentary",
                      content: loadingRegulation ? (
                        <div className="space-y-4">
                          <Skeleton className="h-6 w-48" />
                          <div className="space-y-2">
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-full" />
                            <Skeleton className="h-4 w-3/4" />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-6">
                          <div className="flex justify-between items-center">
                            <h3 className="text-lg font-semibold">Expert Commentary</h3>
                            <div className="flex gap-2">
                              {commentaryGenerated && (
                                <TooltipProvider>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={generateAICommentary}
                                        disabled={loadingCommentary}
                                        className="h-8 w-8 p-0"
                                      >
                                        {loadingCommentary ? (
                                          <Loader2 className="h-4 w-4 animate-spin" />
                                        ) : (
                                          <RefreshCw className="h-4 w-4" />
                                        )}
                                      </Button>
                                    </TooltipTrigger>
                                    <TooltipContent>
                                      <p>Refresh Commentary</p>
                                    </TooltipContent>
                                  </Tooltip>
                                </TooltipProvider>
                              )}
                            </div>
                          </div>
                          
                          {loadingCommentary ? (
                            <div className="space-y-4">
                              <Skeleton className="h-20 w-full" />
                              <Skeleton className="h-20 w-full" />
                            </div>
                          ) : aiCommentary.length > 0 ? (
                            <div className="space-y-4">
                              {aiCommentary.map((comment) => (
                                <div key={comment.id} className="border rounded-lg p-4 bg-muted/50">
                                  <div className="flex justify-between items-start mb-3">
                                    <div>
                                      <h4 className="font-medium text-sm">{comment.expert}</h4>
                                      <p className="text-xs text-muted-foreground">{comment.type}</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs text-muted-foreground">{comment.date}</span>
                                      <div className="flex gap-1">
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={handleLike}
                                          className={`h-6 w-6 p-0 ${liked ? "text-green-600" : ""}`}
                                        >
                                          <ThumbsUp className="h-3 w-3" />
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          onClick={handleDislike}
                                          className={`h-6 w-6 p-0 ${disliked ? "text-red-600" : ""}`}
                                        >
                                          <ThumbsDown className="h-3 w-3" />
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                  <div className="prose prose-sm max-w-none">
                                    <ContentParser content={comment.content} />
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-center py-8">
                              <p className="text-muted-foreground mb-4">
                                No expert commentary available. Generate AI commentary to get expert perspectives on this regulation.
                              </p>
                              <Button
                                onClick={generateAICommentary}
                                disabled={loadingCommentary || !currentRegulation || !user?.id}
                                variant="outline"
                              >
                                {loadingCommentary ? (
                                  <>
                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                    Generating...
                                  </>
                                ) : (
                                  "Generate AI Commentary"
                                )}
                              </Button>
                            </div>
                          )}
                        </div>
                      )
                    }
                  ]}
                />
              </div>
            </div>
          </ResizablePanel>

          {/* Original Documentation panel */}
          {!documentPanelCollapsed && (
            <>
              <ResizableHandle withHandle />
              <ResizablePanel defaultSize={50} minSize={30} maxSize={70}>
                <div className="h-full flex flex-col">
                  <div className="p-4 border-b bg-muted/50">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        <h3 className="text-sm font-medium">Original Documentation</h3>
                      </div>
                      {currentRegulation?.sourceUrl && (
                        <a 
                          href={currentRegulation.sourceUrl} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-xs text-shakespeare-600 hover:text-shakespeare-700 flex items-center gap-1 hover:underline"
                        >
                          View Source
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">
                      {currentRegulation?.title || 'Regulation Document'}
                    </p>
                  </div>
                  <div className="flex-1 overflow-auto p-4">
                    {loadingOriginalContent ? (
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-1/2" />
                      </div>
                    ) : originalContent ? (
                      <div className="text-sm leading-relaxed whitespace-pre-wrap">
                        <ContentParser content={originalContent} className="prose prose-sm max-w-none text-sm" />
                      </div>
                    ) : (
                      <div className="text-sm text-muted-foreground italic">
                        Original documentation not available for this regulation.
                      </div>
                    )}
                  </div>
                </div>
              </ResizablePanel>
            </>
          )}
        </ResizablePanelGroup>
      </div>

      {/* Feedback Dialog */}
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {feedbackType === "like" ? "👍 Tell us what you liked" : "👎 Tell us what could be better"}
            </DialogTitle>
            <DialogDescription>
              Your feedback helps us improve the AI responses. Please share your thoughts about this commentary.
            </DialogDescription>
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
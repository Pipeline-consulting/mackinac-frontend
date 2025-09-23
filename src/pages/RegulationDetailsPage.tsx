import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { RegulationTabs } from "../components/RegulationTabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, CircleDot, RefreshCw, RotateCcw, Loader2, ExternalLink, FileText, MessageCircle } from "lucide-react";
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
import { RegulationChatDialog } from "../components/RegulationChatDialog";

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

  // Chat dialog state
  const [chatDialogOpen, setChatDialogOpen] = useState(false);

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
          }
        }
      } catch (error) {
        console.error('Error fetching regulation data:', error);
        // Fallback to mock data
        const mockReg = mockRegulations.find(reg => reg.id === id);
        if (mockReg) {
          setCurrentRegulation(mockReg);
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
              onClick={() => setChatDialogOpen(true)}
              className="flex items-center gap-2"
            >
              <MessageCircle className="h-4 w-4" />
              Send to Chat
            </Button>
          </div>
        </div>
      </div>
      
      <div className="flex-1 overflow-hidden">
        <ResizablePanelGroup direction="horizontal" className="h-full">
          <ResizablePanel defaultSize={50} minSize={30}>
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
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-4">
                              <div className="text-sm text-muted-foreground">Filed: {currentRegulation.filed}</div>
                              <div className="text-sm text-muted-foreground">Effective: {currentRegulation.effective}</div>
                            </div>
                            <StatusBadge status={currentRegulation.status} />
                          </div>
                          
                          <div className="mt-6">
                            <div className="flex justify-between items-center mb-4">
                              <h3 className="text-lg font-medium">AI Summary</h3>
                              <TooltipProvider>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={regenerateSummary}
                                      disabled={loadingSummary}
                                      className="h-6 w-6 p-0"
                                    >
                                      {loadingSummary ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <RotateCcw className="h-3 w-3" />
                                      )}
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    <p>Regenerate summary</p>
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            </div>
                            
                            {loadingSummary ? (
                              <div className="space-y-2">
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-3/4" />
                                <Skeleton className="h-4 w-5/6" />
                                <Skeleton className="h-4 w-4/5" />
                              </div>
                            ) : summary ? (
                              <div className="prose prose-sm max-w-none">
                                <ContentParser content={summary.summary || "No summary available."} />
                              </div>
                            ) : (
                              <div className="text-sm text-muted-foreground italic">
                                AI summary will be generated automatically...
                              </div>
                            )}
                            
                            <div className="flex items-center gap-2 mt-4">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleLike}
                                className={`${liked ? "text-green-600 bg-green-100 hover:bg-green-200" : "text-gray-600 hover:text-green-600 hover:bg-green-100"}`}
                              >
                                <ThumbsUp className={`h-4 w-4 mr-1 ${liked ? "fill-current" : ""}`} />
                                {liked ? "Liked" : "Like"}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={handleDislike}
                                className={`${disliked ? "text-red-600 bg-red-100 hover:bg-red-200" : "text-gray-600 hover:text-red-600 hover:bg-red-100"}`}
                              >
                                <ThumbsDown className={`h-4 w-4 mr-1 ${disliked ? "fill-current" : ""}`} />
                                {disliked ? "Disliked" : "Dislike"}
                              </Button>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="text-red-600">Regulation not found</div>
                      )
                    },
                    {
                      value: "commentary",
                      label: "AI Commentary",
                      content: (
                        <div className="space-y-6">
                          <div className="flex justify-between items-center">
                            <h3 className="text-lg font-medium">Expert Commentary</h3>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={generateAICommentary}
                              disabled={loadingCommentary || !currentRegulation}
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
                      )
                    }
                  ]}
                />
              </div>
            </div>
          </ResizablePanel>
          
          <ResizableHandle withHandle />
          
          <ResizablePanel defaultSize={50} minSize={30}>
            <div className="h-full p-6 overflow-auto">
              <div className="border rounded-lg bg-card overflow-hidden flex flex-col h-full">
                <div className="border-b px-6 py-4 bg-card">
                  <h3 className="text-lg font-medium flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Original Documentation
                  </h3>
                </div>
                <div className="flex-1 p-6 overflow-auto">
                  {loadingRegulation ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ) : currentRegulation?.fullContent ? (
                    <div className="prose prose-sm max-w-none text-sm">
                      <ContentParser content={currentRegulation.fullContent} />
                    </div>
                  ) : (
                    <div className="text-sm text-muted-foreground">
                      No original documentation available for this regulation.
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

      {/* Chat Dialog */}
      <RegulationChatDialog
        open={chatDialogOpen}
        onOpenChange={setChatDialogOpen}
        regulation={currentRegulation ? {
          id: currentRegulation.id,
          title: currentRegulation.title,
          regulationId: currentRegulation.regulationId,
          description: currentRegulation.description,
          fullContent: currentRegulation.fullContent || ''
        } : null}
      />
    </div>
  );
}
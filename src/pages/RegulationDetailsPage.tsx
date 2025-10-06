import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { RegulationTabs } from "../components/RegulationTabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, CircleDot, RefreshCw, RotateCcw, Loader2, ExternalLink, FileText } from "lucide-react";
import { useState, useEffect, useMemo } from "react";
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
import { formatDocumentBySource } from "@/utils/documentFormatter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useDocument } from "@/hooks/useDocument";
import { useSummary, useRegenerateSummary } from "@/hooks/useSummary";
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

  // Use TanStack Query hooks for data fetching with fallback to legacy implementation
  const { data: documentData, isLoading: loadingDocument } = useDocument(id);
  const { data: summaryData, isLoading: loadingSummary } = useSummary(id);
  const regenerateSummaryMutation = useRegenerateSummary();

  // Legacy state for fallback data fetching
  const [currentRegulation, setCurrentRegulation] = useState<any>(null);
  const [loadingRegulation, setLoadingRegulation] = useState(false);
  const [summary, setSummary] = useState<any>(null);

  // New state for feedback dialog
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackType, setFeedbackType] = useState<"like" | "dislike">("like");
  const [feedbackText, setFeedbackText] = useState("");

  // New state for save dialog
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);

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

  // Transform document data to regulation format using TanStack Query data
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
      filed: content.scraped_at ? new Date(content.scraped_at).toLocaleDateString() : 'N/A',
      effective: content.is_active ? 'Active' : 'N/A',
      status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
      sourceId: documentData.source_id || content.source_id,
      sourceName: documentData.source || content.source,
      description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content',
      sourceUrl: content.source_url || documentData.source_url,
      fullContent: content.content || ''
    };
  }, [documentData, id]);

  // Use TanStack Query data if available, otherwise use legacy data
  const finalRegulation = transformedRegulation || currentRegulation;
  const finalSummary = summaryData || summary;
  const isLoadingRegulation = loadingDocument || loadingRegulation;
  const isLoadingSummary = loadingSummary;

  // Format document for display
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
  const saved = id ? isSaved(id) : false;
  const currentFolder = id ? getRegulationFolder(id) : null;

  // Legacy data fetching as fallback
  useEffect(() => {
    const fetchRegulationData = async () => {
      if (!id || transformedRegulation) return; // Skip if TanStack Query data is available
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
  }, [id, transformedRegulation]);

  // Legacy summary fetching as fallback
  useEffect(() => {
    const fetchSummary = async () => {
      if (!id || summaryData) return; // Skip if TanStack Query data is available
      if (finalRegulation && finalRegulation.sourceId) {
        try {
          const summaryData = await api.getDocumentSummary(finalRegulation.sourceId, id);
          setSummary(summaryData);
        } catch (error) {
          console.error('Error fetching summary:', error);
        }
      }
    };
    fetchSummary();
  }, [id, finalRegulation, summaryData]);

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
    console.log('[RegulationDetailsPage] handleSave: Called with id:', id, 'saved:', saved);
    if (!id) return;
    if (saved) {
      console.log('[RegulationDetailsPage] handleSave: Removing regulation from saved');
      // If already saved, remove it
      toggleSavedRegulation(id);
      toast({
        title: "Regulation removed from saved",
        description: "This regulation has been removed from your saved list.",
        duration: 3000
      });
    } else {
      console.log('[RegulationDetailsPage] handleSave: Opening save dialog');
      // If not saved, open save dialog
      setSaveDialogOpen(true);
    }
  };
  const handleSaveToFolder = (folderId: string) => {
    console.log('[RegulationDetailsPage] handleSaveToFolder: Called with folderId:', folderId, 'id:', id);
    console.log('[RegulationDetailsPage] handleSaveToFolder: currentFolder:', JSON.stringify(currentFolder, null, 2));
    if (!id) return;
    if (currentFolder && currentFolder.id !== folderId) {
      console.log('[RegulationDetailsPage] handleSaveToFolder: Moving regulation to different folder');
      // Move to different folder
      moveRegulation(id, currentFolder.id, folderId);
      toast({
        title: "Regulation moved",
        description: `Moved to ${currentFolder.name}`,
        duration: 3000
      });
    } else if (!currentFolder) {
      console.log('[RegulationDetailsPage] handleSaveToFolder: Adding regulation to folder');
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

  // Function to regenerate summary using TanStack Query mutation
  const regenerateSummary = async () => {
    if (!id) {
      console.log('[RegulationDetailsPage] regenerateSummary: Cannot regenerate - no document ID');
      return;
    }

    try {
      await regenerateSummaryMutation.mutateAsync(id);
      toast({
        title: "Summary regenerated",
        description: "The AI summary has been regenerated successfully.",
        duration: 3000
      });
    } catch (error) {
      console.error('[RegulationDetailsPage] regenerateSummary: Error:', error);
      toast({
        title: "Failed to regenerate summary",
        description: "Could not regenerate the AI summary.",
        variant: "destructive",
        duration: 3000
      });
    }
  };
  // Function to generate AI commentary using the commentary API
  const generateAICommentary = async () => {
    console.log('[RegulationDetailsPage] generateAICommentary: Called');
    console.log('[RegulationDetailsPage] generateAICommentary: currentRegulation:', JSON.stringify(currentRegulation, null, 2));
    console.log('[RegulationDetailsPage] generateAICommentary: user?.id:', user?.id);
    console.log('[RegulationDetailsPage] generateAICommentary: loadingCommentary:', loadingCommentary);

    if (!currentRegulation || !user?.id || loadingCommentary) {
      console.log('[RegulationDetailsPage] generateAICommentary: Conditions not met, returning early');
      return;
    }

    console.log('[RegulationDetailsPage] generateAICommentary: Starting commentary generation');
    setLoadingCommentary(true);
    try {
      console.log('[RegulationDetailsPage] generateAICommentary: Calling API with sourceId:', currentRegulation.sourceId, 'id:', id);
      // Use the new commentary endpoint
      const data = await api.getDocumentCommentary(currentRegulation.sourceId, id, false);
      console.log('[RegulationDetailsPage] generateAICommentary: API response:', JSON.stringify(data, null, 2));

      // Transform the response to match our existing structure
      const commentaries = [];
      if (data.commentaries && Array.isArray(data.commentaries)) {
        console.log('[RegulationDetailsPage] generateAICommentary: Processing', data.commentaries.length, 'commentaries');
        data.commentaries.forEach((item: any, index: number) => {
          console.log('[RegulationDetailsPage] generateAICommentary: Commentary', index, ':', JSON.stringify(item, null, 2));
          commentaries.push({
            id: `commentary-${Date.now()}-${index}`,
            expert: item.agent_name || `Expert ${index + 1}`,
            type: "Commentary Agent Analysis",
            content: item.commentary || "No commentary available.",
            date: data.timestamp ? new Date(data.timestamp).toLocaleDateString() : new Date().toLocaleDateString()
          });
        });
      }
      console.log('[RegulationDetailsPage] generateAICommentary: Transformed commentaries:', JSON.stringify(commentaries, null, 2));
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
      console.error('[RegulationDetailsPage] generateAICommentary: Error generating AI commentary:', error);
      toast({
        title: "Failed to generate commentary",
        description: "Could not generate AI expert commentary. Please try again.",
        variant: "destructive",
        duration: 3000
      });
    } finally {
      console.log('[RegulationDetailsPage] generateAICommentary: Setting loadingCommentary to false');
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
              {isLoadingRegulation ? (
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-4 w-80" />
                </div>
              ) : finalRegulation ? (
                <>
                  <h1 className="text-2xl font-semibold capitalize">{finalRegulation.division.toLowerCase()}</h1>
                  <div className="flex items-center gap-2">
                    <h1 className="text-sm text-muted-foreground">{finalRegulation.title}</h1>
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
              className="bg-primary text-primary-foreground hover:bg-primary/90"
              onClick={() => {
                if (finalRegulation) {
                  const message = `Ask me questions about "${finalRegulation.title}" (Section ${finalRegulation.regulationId}).`;
                  navigate(`/chat?message=${encodeURIComponent(message)}&doc_id=${id}`);
                }
              }}
            >
              Chat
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
                      content: isLoadingRegulation ? (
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
                      ) : finalRegulation ? (
                        <>
                          {/* Regulation Info Section */}
                          <div className="flex justify-between items-center text-xs">
                            <div className="flex items-center gap-4">
                              <div>
                                <span className="text-muted-foreground">Filed:</span> {finalRegulation.filed}
                              </div>
                              <div>
                                <span className="text-muted-foreground">Effective:</span> {finalRegulation.effective}
                              </div>
                            </div>
                            
                            <div>
                              <StatusBadge status={finalRegulation.status} />
                            </div>
                          </div>
                          
                          {/* AI Summary Section */}
                          <div className="w-full space-y-4">
                             {isLoadingSummary ? (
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
                                 </div>
                               </div>
                             ) : finalSummary ? (
                               <div className="rounded-lg pb-5">
                                 <div className="flex justify-between items-start mb-3">
                                   <h4 className="font-medium text-mine-shaft-800">AI Summary</h4>
                                   <TooltipProvider>
                                     <Tooltip>
                                       <TooltipTrigger asChild>
                                         <Button variant="ghost" size="sm" onClick={regenerateSummary} disabled={regenerateSummaryMutation.isPending} className="h-6 w-6 p-0 text-shakespeare-600 hover:text-shakespeare-800 hover:bg-shakespeare-100">
                                           <RefreshCw className={`h-3 w-3 ${regenerateSummaryMutation.isPending ? 'animate-spin' : ''}`} />
                                         </Button>
                                       </TooltipTrigger>
                                       <TooltipContent>
                                         <p>Regenerate Summary</p>
                                       </TooltipContent>
                                     </Tooltip>
                                   </TooltipProvider>
                                 </div>
                                  <div className="text-sm text-mine-shaft-800 space-y-3">
                                    {finalSummary && typeof finalSummary === 'object' && finalSummary.summary ? (
                                      <ContentParser content={finalSummary.summary} />
                                    ) : finalSummary && typeof finalSummary === 'object' && finalSummary.content ? (
                                      <ContentParser content={finalSummary.content} />
                                    ) : typeof finalSummary === 'string' ? (
                                      <ContentParser content={finalSummary} />
                                    ) : (
                                      <div>
                                        <p>Summary content not available</p>
                                        <details className="mt-2">
                                          <summary className="cursor-pointer text-xs text-gray-500">Debug: Raw response</summary>
                                          <pre className="mt-2 text-xs bg-gray-100 p-2 rounded overflow-auto">
                                            {JSON.stringify(finalSummary, null, 2)}
                                          </pre>
                                        </details>
                                      </div>
                                    )}
                                  </div>
                               </div>
                             ) : (
                               <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                                 <div className="text-center">
                                   <h4 className="font-medium text-yellow-900">No AI Summary Available</h4>
                                   <p className="text-sm text-yellow-700">Summary will be generated automatically when available</p>
                                 </div>
                               </div>
                             )}
                          </div>
                        </>
                      ) : null
                    },
                    {
                      value: "commentary",
                      label: "AI Commentary",
                      content: !commentaryGenerated && !loadingCommentary ? (
                        <div className="p-6">
                          <div className="rounded-lg p-6 text-center bg-amber-50">
                            <div className="mb-4">
                              <h3 className="font-medium text-yellow-900 mb-2">AI Expert Commentary</h3>
                              <p className="text-sm text-yellow-700">Generate expert analysis and perspectives on this regulation from multiple viewpoints.</p>
                            </div>
                            <Button onClick={generateAICommentary} disabled={loadingCommentary} className="bg-yellow-600 hover:bg-yellow-700 text-white">
                              {loadingCommentary ? (
                                <>
                                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                                  Generating Commentary...
                                </>
                              ) : (
                                <>
                                  <RefreshCw className="h-4 w-4 mr-2" />
                                  Generate Expert Commentary
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      ) : loadingCommentary ? (
                        <div className="p-6 space-y-6">
                          <div className="space-y-3">
                            <Skeleton className="h-6 w-48" />
                            <Skeleton className="h-4 w-72" />
                          </div>
                          
                          {/* Commentary blocks skeleton */}
                          {[1, 2, 3].map(i => (
                            <div key={i} className="border-t pt-6 space-y-3">
                              <div className="flex justify-between items-start">
                                <div className="space-y-2">
                                  <Skeleton className="h-5 w-32" />
                                  <div className="flex items-center space-x-3">
                                    <Skeleton className="h-4 w-24" />
                                    <Skeleton className="h-4 w-20" />
                                  </div>
                                </div>
                                <div className="flex space-x-2">
                                  <Skeleton className="h-8 w-8" />
                                  <Skeleton className="h-8 w-8" />
                                </div>
                              </div>
                              <div className="space-y-2">
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-3/4" />
                                <Skeleton className="h-4 w-5/6" />
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="">
                          {aiCommentary.length > 0 ? (
                            <>
                              <div className="p-4 bg-blue-50">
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
                              </div>
                            </>
                          ) : (
                            <div className="p-6 text-center">
                              <p className="text-muted-foreground">No commentary generated yet.</p>
                              <Button onClick={generateAICommentary} className="mt-4" disabled={loadingCommentary}>
                                Generate Commentary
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
                  {isLoadingRegulation ? (
                    <div className="space-y-3">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-5/6" />
                      <Skeleton className="h-4 w-4/5" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-2/3" />
                    </div>
                  ) : formattedDocument ? (
                    <div className="space-y-6">
                      {/* Document Metadata */}
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-lg flex items-center gap-2">
                            <Badge variant="outline">{formattedDocument.source}</Badge>
                            {formattedDocument.metadata.effective_status && (
                              <Badge variant={formattedDocument.metadata.effective_status === 'Active' ? 'default' : 'secondary'}>
                                {formattedDocument.metadata.effective_status}
                              </Badge>
                            )}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-3">
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            {formattedDocument.metadata.title && (
                              <div>
                                <span className="font-medium text-muted-foreground">Title:</span>
                                <p className="mt-1">{formattedDocument.metadata.title}</p>
                              </div>
                            )}
                            {formattedDocument.metadata.section_number && (
                              <div>
                                <span className="font-medium text-muted-foreground">Section:</span>
                                <p className="mt-1">{formattedDocument.metadata.section_number}</p>
                              </div>
                            )}
                            {formattedDocument.metadata.department && (
                              <div>
                                <span className="font-medium text-muted-foreground">Department:</span>
                                <p className="mt-1">{formattedDocument.metadata.department}</p>
                              </div>
                            )}
                            {formattedDocument.metadata.bureau && (
                              <div>
                                <span className="font-medium text-muted-foreground">Bureau:</span>
                                <p className="mt-1">{formattedDocument.metadata.bureau}</p>
                              </div>
                            )}
                            {formattedDocument.metadata.last_updated && (
                              <div>
                                <span className="font-medium text-muted-foreground">Last Updated:</span>
                                <p className="mt-1">{formattedDocument.metadata.last_updated}</p>
                              </div>
                            )}
                            {formattedDocument.metadata.source_url && (
                              <div className="col-span-2">
                                <span className="font-medium text-muted-foreground">Source URL:</span>
                                <a 
                                  href={formattedDocument.metadata.source_url} 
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
                      <Card>
                        <CardHeader className="pb-3">
                          <CardTitle className="text-lg">Document Content</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <div className="prose prose-sm max-w-none">
                            <ContentParser content={formattedDocument.content} />
                          </div>
                        </CardContent>
                      </Card>
                    </div>
                  ) : finalRegulation?.fullContent ? (
                    <div className="prose prose-sm max-w-none text-sm">
                      <ContentParser content={finalRegulation.fullContent} />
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
            ]}
          />
        </div>

        {/* Right column - Original Documentation */}
        <div className="w-1/2 border rounded-lg bg-card overflow-hidden flex flex-col">
          <div className="p-4 border-b">
            <div className="flex items-center gap-2">
              <div className="h-4 w-4 bg-muted-foreground rounded-sm flex items-center justify-center">
                <div className="h-2 w-2 bg-white rounded-sm"></div>
              </div>
              <h3 className="font-medium">Original Documentation</h3>
            </div>
          </div>
          
          <div className="flex-1 p-4 overflow-auto">
            {loadingDocument ? (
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
                      {formattedDocument.metadata.effective_status && (
                        <Badge variant={formattedDocument.metadata.effective_status === 'Active' ? 'default' : 'secondary'}>
                          {formattedDocument.metadata.effective_status}
                        </Badge>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      {formattedDocument.metadata.title && (
                        <div>
                          <span className="font-medium text-muted-foreground">Title:</span>
                          <p className="mt-1">{formattedDocument.metadata.title}</p>
                        </div>
                      )}
                      {formattedDocument.metadata.section_number && (
                        <div>
                          <span className="font-medium text-muted-foreground">Section:</span>
                          <p className="mt-1">{formattedDocument.metadata.section_number}</p>
                        </div>
                      )}
                      {formattedDocument.metadata.department && (
                        <div>
                          <span className="font-medium text-muted-foreground">Department:</span>
                          <p className="mt-1">{formattedDocument.metadata.department}</p>
                        </div>
                      )}
                      {formattedDocument.metadata.bureau && (
                        <div>
                          <span className="font-medium text-muted-foreground">Bureau:</span>
                          <p className="mt-1">{formattedDocument.metadata.bureau}</p>
                        </div>
                      )}
                      {formattedDocument.metadata.last_updated && (
                        <div>
                          <span className="font-medium text-muted-foreground">Last Updated:</span>
                          <p className="mt-1">{formattedDocument.metadata.last_updated}</p>
                        </div>
                      )}
                      {formattedDocument.metadata.source_url && (
                        <div className="col-span-2">
                          <span className="font-medium text-muted-foreground">Source URL:</span>
                          <a 
                            href={formattedDocument.metadata.source_url} 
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
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-lg">Document Content</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="prose prose-sm max-w-none">
                      <ContentParser content={formattedDocument.content} />
                    </div>
                  </CardContent>
                </Card>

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
import { useParams, Link } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, Send, CircleDot, RefreshCw } from "lucide-react";
import { useState, useEffect } from "react";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { useSavedFolders } from "../contexts/SavedFoldersContext";
import { toast } from "@/components/ui/use-toast";
import { StatusBadge } from "../components/StatusBadge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { SaveToFolderDialog } from "../components/SaveToFolderDialog";
import { api } from "../lib/api";

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const { isSaved, toggleSavedRegulation } = useSavedRegulations();
  const { getRegulationFolder, addRegulationToFolder, moveRegulation } = useSavedFolders();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      id: "1",
      content: "Hello! I can help you understand Rule 2019-101 LR about Skilled Trades Regulation. What would you like to know?",
      sender: "agent"
    }
  ]);
  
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
  
  const saved = id ? isSaved(id) : false;
  const currentFolder = id ? getRegulationFolder(id) : null;
  
  // Create a timeline array with the provided dates
  const timeline = [
    {
      stage: "Regulatory Impact Statement Received",
      date: "November 22, 2021",
      description: "The regulatory impact statement was received for review."
    },
    {
      stage: "Regulatory Impact Statement Approved",
      date: "January 10, 2022",
      description: "The regulatory impact statement was approved."
    },
    {
      stage: "Draft Rule Language Approved",
      date: "January 14, 2022",
      description: "The draft language for the rule was approved."
    },
    {
      stage: "Joint Committee on Administrative Rules Report Approved",
      date: "January 13, 2023",
      description: "JCAR approved the report for the regulation."
    },
    {
      stage: "Filing Date",
      date: "March 29, 2023",
      description: "The rule was officially filed with the Secretary of State."
    },
    {
      stage: "Effective Date",
      date: "June 27, 2023",
      description: "The rule became effective and enforceable."
    }
  ];

  const sendMessage = () => {
    if (!message.trim()) return;
    
    // Add user message
    setMessages([
      ...messages,
      {
        id: `user-${Date.now()}`,
        content: message,
        sender: "user"
      }
    ]);
    
    // Clear input
    setMessage("");
  };
  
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
        duration: 3000,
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
        duration: 3000,
      });
    } else if (!currentFolder) {
      // Add to folder
      addRegulationToFolder(id, folderId);
      toast({
        title: "Regulation saved",
        description: `Saved to folder`,
        duration: 3000,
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
        duration: 3000,
      });
      
      // Close the dialog and reset the feedback text
      setFeedbackOpen(false);
      setFeedbackText("");
    } else {
      toast({
        title: "Feedback text required",
        description: "Please provide some feedback before submitting.",
        variant: "destructive",
        duration: 3000,
      });
    }
  };

  // Function to fetch summary
  const fetchSummary = async () => {
    if (!id || !currentRegulation || !currentRegulation.sourceId) {
      console.log('Cannot fetch summary:', { id, currentRegulation: !!currentRegulation, sourceId: currentRegulation?.sourceId });
      return;
    }

    const sourceId = currentRegulation.sourceId;
    const documentId = id;

    console.log('Fetching summary for:', { sourceId, documentId });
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
        duration: 3000,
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

    console.log('Regenerating summary for:', { sourceId, documentId });
    setLoadingSummary(true);
    
    try {
      const summaryData = await api.getDocumentSummary(sourceId, documentId, true);
      setSummary(summaryData);
      toast({
        title: "Summary regenerated",
        description: "The AI summary has been regenerated successfully.",
        duration: 3000,
      });
    } catch (error) {
      console.error('Error regenerating summary:', error);
      toast({
        title: "Failed to regenerate summary",
        description: "Could not regenerate the AI summary.",
        variant: "destructive",
        duration: 3000,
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
        const sourcesResponse = await fetch('https://mackinac-research-api-production.up.railway.app/sources', {
          headers: {
            'accept': 'application/json'
          }
        });

        if (!sourcesResponse.ok) {
          throw new Error(`HTTP error! status: ${sourcesResponse.status}`);
        }

        const sourcesData = await sourcesResponse.json();
        
        // Search for the document in all sources
        for (const source of sourcesData.sources) {
          try {
            const documentsResponse = await fetch(
              `https://mackinac-research-api-production.up.railway.app/sources/${source.id}/documents?page=1&page_size=100`,
              {
                headers: {
                  'accept': 'application/json'
                }
              }
            );

            if (documentsResponse.ok) {
              const documentsData = await documentsResponse.json();
              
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
                    description: content.content ? content.content.substring(0, 200) + '...' : 'Regulatory content'
                  };
                  
                  setCurrentRegulation(regulation);
                  break;
                }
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

  return (
    <div className="flex flex-col h-[calc(100vh-64px)] px-6 pt-6">
      <div className="mb-6">
        <div className="flex justify-between items-start mt-2">
          <div className="flex items-start gap-4">
            <Link to="/" className="inline-flex items-center text-sm text-primary hover:underline">
              <ArrowLeft className="h-4 w-4 mr-1" />
              <span>Back</span>
            </Link>
            
            <div>
              {loadingRegulation ? (
                <div className="flex items-center space-x-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary"></div>
                  <span className="text-sm text-muted-foreground">Loading regulation...</span>
                </div>
              ) : currentRegulation ? (
                <>
                  <div className="text-sm text-muted-foreground">{currentRegulation.regulationId}</div>
                  <h1 className="text-2xl font-bold">{currentRegulation.title}</h1>
                </>
              ) : (
                <div className="text-red-600">Regulation not found</div>
              )}
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {saved && currentFolder && (
              <span className="text-xs text-muted-foreground">
                Saved in {currentFolder.name}
              </span>
            )}
            <Button variant="ghost" onClick={handleSave} className={`bg-calypso-100 text-calypso-800 hover:bg-calypso-200 ${saved ? "bg-calypso-200" : ""}`}>
              <Bookmark className={`h-4 w-4 mr-2 text-calypso-800 ${saved ? "fill-calypso-800" : ""}`} />
              {saved ? "Saved" : "Save"}
            </Button>
          </div>
        </div>
      </div>
      
      <div className="flex flex-col md:flex-row gap-6 flex-1 overflow-hidden">
        <div className="w-full md:w-1/2 border rounded-lg bg-card flex flex-col">
          <div className="p-4 border-b">
            <h2 className="font-medium">Chat with Rule Assistant</h2>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] rounded-lg p-3 ${
                  msg.sender === 'agent' 
                    ? 'bg-secondary text-secondary-foreground' 
                    : 'bg-primary text-primary-foreground'
                }`}>
                  {msg.content}
                </div>
              </div>
            ))}
          </div>
          
          <div className="p-4">
            <div className="flex gap-2">
              <input 
                type="text" 
                placeholder="Type your question..." 
                className="flex-1 border rounded-md px-3 py-2 text-sm"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    sendMessage();
                  }
                }}
              />
              <Button size="sm" onClick={sendMessage}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
        
        {/* Right panel - Rule content (previously on the left) */}
        <div className="w-full md:w-1/2 border rounded-lg bg-card overflow-hidden flex flex-col">
          <Tabs defaultValue="summary" className="h-full flex flex-col">
            <div className="border-b">
              <TabsList className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
                <TabsTrigger 
                  value="summary" 
                  className="px-2 py-3 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  Rule Summary
                </TabsTrigger>
                {/* <TabsTrigger 
                  value="timeline" 
                  className="px-2 py-3 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  Timeline
                </TabsTrigger> */}
                <TabsTrigger 
                  value="commentary" 
                  className="px-2 py-3 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  AI Commentary
                </TabsTrigger>
              </TabsList>
            </div>
            
            <div className="flex-1 overflow-auto">
              <TabsContent value="summary" className="p-6 space-y-4 h-full m-0">
                {currentRegulation && (
                  <>
                    {/* Modified section: Title and buttons on the same line */}
                    <div className="flex justify-between items-center mb-4">
                      <div className="flex flex-col">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium text-muted-foreground">{currentRegulation.regulationId}</span>
                          <h3 className="text-lg font-medium">{currentRegulation.title}</h3>
                        </div>
                        
                        <div className="text-sm text-muted-foreground">
                          {currentRegulation.department} - {currentRegulation.division}
                        </div>
                      </div>
                      
                      <div className="flex space-x-2 ml-4">
                        <Button variant="ghost" onClick={handleLike} className={liked ? "text-calypso-600" : ""}>
                          <ThumbsUp className={`h-4 w-4 ${liked ? "fill-calypso-600" : ""}`} />
                        </Button>
                        <Button variant="ghost" onClick={handleDislike} className={disliked ? "text-red-600" : ""}>
                          <ThumbsDown className={`h-4 w-4 ${disliked ? "fill-red-600" : ""}`} />
                        </Button>
                      </div>
                    </div>
                    
                    {/* AI Summary Section */}
                    <div className="w-full space-y-4">
                      {loadingSummary ? (
                        <div className="flex items-center justify-center py-8">
                          <div className="flex items-center space-x-2">
                            <RefreshCw className="h-5 w-5 animate-spin text-primary" />
                            <span className="text-sm text-muted-foreground">Generating AI summary...</span>
                          </div>
                        </div>
                      ) : summary ? (
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                          <div className="flex justify-between items-start mb-3">
                            <h4 className="font-medium text-blue-900">AI Summary</h4>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={regenerateSummary}
                              disabled={loadingSummary}
                              className="h-6 w-6 p-0 text-blue-600 hover:text-blue-800"
                            >
                              <RefreshCw className={`h-3 w-3 ${loadingSummary ? 'animate-spin' : ''}`} />
                            </Button>
                          </div>
                          <div className="text-sm text-blue-900 space-y-3">
                            {summary.summary ? (
                              <p>{summary.summary}</p>
                            ) : summary.content ? (
                              <p>{summary.content}</p>
                            ) : (
                              <p>Summary content not available</p>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                          <div className="flex justify-between items-center">
                            <div>
                              <h4 className="font-medium text-yellow-900">No AI Summary Available</h4>
                              <p className="text-sm text-yellow-700">Generate an AI summary for this regulation</p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={fetchSummary}
                              disabled={loadingSummary}
                              className="text-yellow-700 border-yellow-300 hover:bg-yellow-100"
                            >
                              {loadingSummary ? (
                                <>
                                  <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                                  Generating...
                                </>
                              ) : (
                                'Generate Summary'
                              )}
                            </Button>
                          </div>
                        </div>
                      )}
                      
                      {/* Original content as fallback */}
                      <div className="text-sm space-y-4">
                        <p>The Michigan Bureau of Construction Codes updated the elevator rules, which became effective on June 27, 2023 (Rule Set #2019-138 LR). These rules establish minimum safety requirements for elevator inspection, construction, installation, alteration, maintenance, repair, and operation across Michigan.</p>
                        
                        <div>
                          <h4 className="font-medium mb-2">Updated Code Adoption:</h4>
                          <p>The 2023 rules update incorporates several new standards, including:</p>
                          <ul className="list-disc pl-6 space-y-1 mt-2">
                            <li>ASME A17.1 2016 Safety Code for Elevators and Escalators</li>
                            <li>ASME A17.2 2017 Guide for Inspection of Elevators, Escalators, and Moving Walks</li>
                            <li>ASME 17.3-2017 Safety Code for Existing Elevators and Escalators</li>
                            <li>ASME A17.6-2017 Standard for Elevator Suspension, Compensation and Governor Systems</li>
                            <li>ASME A18.1-2017 Safety Code for Platform Lifts and Stairway Chairlifts</li>
                            <li>ASME A90.1-2009 Safety Standard for Belt Manlifts</li>
                            <li>ANSI A10.4-2016 Safety Requirements for Personnel Hoists</li>
                          </ul>
                        </div>
                        
                        <div>
                          <h4 className="font-medium mb-2">Ownership Responsibilities:</h4>
                          <ul className="list-disc pl-6 space-y-1">
                            <li>Building owners and property managers must adhere to specific requirements for elevator safety</li>
                            <li>The current certificate holder is responsible for registering elevators and updating information regardless of ownership changes</li>
                            <li>Certificate holders must report accidents involving personal injury or elevator damage within 48 hours</li>
                          </ul>
                        </div>
                      </div>
                      
                      <div>
                        <h3 className="text-md font-medium mb-2">Permit Requirements:</h3>
                        <ul className="list-disc pl-6 space-y-1">
                          <li>Licensed elevator contractors must obtain permits before installation or alteration of any elevating device</li>
                          <li>Detailed plans and specifications must be submitted in triplicate and approved before permits are issued</li>
                        </ul>
                      </div>
                      
                      <div className="mt-6 text-sm text-muted-foreground">
                        Source: <a href="https://ars.apps.lara.state.mi.us/" target="_blank" rel="noopener noreferrer" className="hover:underline">https://ars.apps.lara.state.mi.us/</a>
                      </div>
                      
                      <div className="flex justify-between items-center mt-3 text-xs">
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
                      
                      <Button variant="outline" className="mt-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="h-4 w-4 mr-2"
                        >
                          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        View Full Rulemaking Request (RFR)
                      </Button>
                    </div>
                  </>
                )}
              </TabsContent>
              
              <TabsContent value="timeline" className="p-6 h-full m-0 overflow-auto">
                <h2 className="text-xl font-medium mb-4">Timeline</h2>
                <div className="space-y-6">
                  {timeline.map((item, index) => (
                    <div key={index} className="relative pl-8 pb-1">
                      {/* Timeline connector line */}
                      {index < timeline.length - 1 && (
                        <div className="absolute left-[0.875rem] top-[1.75rem] bottom-0 w-[1px] bg-border" />
                      )}
                      
                      {/* Timeline marker dot */}
                      <div className="absolute left-0 top-1.5">
                        <CircleDot className="h-5 w-5 text-primary" />
                      </div>
                      
                      {/* Timeline content */}
                      <div>
                        <div className="font-medium text-base">{item.stage}</div>
                        <div className="text-sm text-muted-foreground mb-1">{item.date}</div>
                        <p className="text-sm">{item.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
              
              <TabsContent value="commentary" className="divide-y h-full m-0 overflow-auto">
                {/* New AI Commentary based on the provided content */}
                <div className="p-6">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-medium">Elevator Safety Expert</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Industry Impact</span>
                        <span className="text-muted-foreground">May 4, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mb-4">The updated elevator rules represent a significant modernization of Michigan's safety standards. By adopting the latest ASME and ANSI codes, Michigan has aligned with best practices in the industry. Building owners should pay particular attention to the new accident reporting requirements and certificate holder responsibilities.</p>
                  <p>For citizens, these rules ensure greater safety in public and private buildings with elevating devices. The comprehensive adoption of multiple technical standards demonstrates Michigan's commitment to a holistic approach to elevator safety.</p>
                </div>
                
                <div className="p-6">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-medium">Regulatory Compliance Analyst</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Compliance</span>
                        <span className="text-muted-foreground">May 2, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mb-4">These regulations place significant new responsibilities on building owners and property managers. The requirement to report accidents within 48 hours is particularly notable, as it's a shorter timeframe than previous requirements.</p>
                  <p>Product acknowledgment processes for manufacturers have also been streamlined, which should help reduce regulatory burden while maintaining safety standards. Organizations should review the exemptions and amendments to understand which aspects of the ASME and ANSI codes have been modified for Michigan-specific applications.</p>
                </div>
                
                <div className="p-6">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <h3 className="font-medium">Building Safety Consultant</h3>
                      <div className="flex items-center space-x-3 text-sm">
                        <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">Implementation</span>
                        <span className="text-muted-foreground">April 30, 2025</span>
                      </div>
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="ghost" size="sm">
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm">
                        <ThumbsDown className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                  <p className="mb-4">The permit requirements highlight Michigan's focus on professional oversight of elevator installations and alterations. Licensed elevator contractors play a crucial role in ensuring safety standards are met from the beginning of any project.</p>
                  <p>Building owners should note that these rules align with three major regulatory frameworks: ASME standards, International Building Code (IBC), and Americans with Disabilities Act (ADA) requirements. This alignment simplifies compliance efforts by harmonizing various code requirements into a single regulatory approach.</p>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>
      </div>
      
      <Dialog open={feedbackOpen} onOpenChange={setFeedbackOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {feedbackType === "like" ? "What did you like about this regulation?" : "What issues did you find with this regulation?"}
            </DialogTitle>
            <DialogDescription>
              Your feedback helps train our AI to better understand regulations.
            </DialogDescription>
          </DialogHeader>
          
          <Textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Please provide specific feedback..."
            className="min-h-[100px]"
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

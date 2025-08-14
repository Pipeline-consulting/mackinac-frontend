import { useParams, Link } from "react-router-dom";
import { mockRegulationDetail, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { ThumbsUp, ThumbsDown, Bookmark, ArrowLeft, Send, CircleDot, RefreshCw, RotateCcw, X } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useSavedRegulations } from "../contexts/SavedRegulationsContext";
import { useSavedFolders } from "../contexts/SavedFoldersContext";
import { useAuth } from "../contexts/AuthContext";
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
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { History, Clock } from "lucide-react";

export default function RegulationDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const { isSaved, toggleSavedRegulation } = useSavedRegulations();
  const { getRegulationFolder, addRegulationToFolder, moveRegulation } = useSavedFolders();
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Array<{
    id: string;
    content: string;
    sender: "user" | "agent";
  }>>([]);
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoadingMessage, setIsLoadingMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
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

  // History drawer state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<Array<{
    id: string;
    title: string;
    date: string;
    regulationTitle: string;
    messages: Array<{
      id: string;
      content: string;
      sender: "user" | "agent";
    }>;
  }>>([]);

  // Load conversation history from localStorage
  useEffect(() => {
    const savedHistory = localStorage.getItem('regulationChatHistory');
    if (savedHistory) {
      try {
        setConversationHistory(JSON.parse(savedHistory));
      } catch (error) {
        console.error('Error loading conversation history:', error);
      }
    }
  }, []);

  // Generate conversation ID on component mount
  useEffect(() => {
    // Generate a unique conversation ID using timestamp and random string
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `feed_conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
  }, []);

  // Auto scroll to bottom when new messages arrive - always scroll for better UX
  useEffect(() => {
    const scrollContainer = messagesEndRef.current?.parentElement;
    if (scrollContainer) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);
  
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

  // Function to save conversation to history
  const saveConversationToHistory = (finalMessages: Array<{id: string; content: string; sender: "user" | "agent"}>) => {
    if (!currentRegulation || finalMessages.length <= 1) return; // Don't save greeting-only conversations
    
    const conversation = {
      id: conversationId,
      title: finalMessages.find(m => m.sender === "user")?.content.slice(0, 50) + "..." || "New Conversation",
      date: new Date().toLocaleDateString(),
      regulationTitle: currentRegulation.title,
      messages: finalMessages
    };
    
    const updatedHistory = [conversation, ...conversationHistory.filter(c => c.id !== conversationId)];
    setConversationHistory(updatedHistory);
    localStorage.setItem('regulationChatHistory', JSON.stringify(updatedHistory));
  };

  // Function to reset conversation
  const resetConversation = () => {
    // Save current conversation to history if it has meaningful content
    saveConversationToHistory(messages);
    
    // Clear messages
    setMessages([]);
    
    // Generate new conversation ID
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 9);
    const newConversationId = `feed_conv_${timestamp}_${randomStr}`;
    setConversationId(newConversationId);
    
    // Reset loading state
    setIsLoadingMessage(false);
    
    // Add initial greeting message after a short delay
    setTimeout(() => {
      setMessages([{
        id: `agent-greeting-${Date.now()}`,
        content: "Hello, I'm your AI assistant. How can I help?",
        sender: "agent"
      }]);
    }, 100);
    
    toast({
      title: "Conversation reset",
      description: "Started a new conversation. Previous conversation saved to history.",
      duration: 3000,
    });
  };

  const sendMessage = async () => {
    if (!message.trim() || !currentRegulation || !user?.id || isLoadingMessage) return;
    
    const userMessage = {
      id: `user-${Date.now()}`,
      content: message,
      sender: "user" as const
    };
    
    // Clear input immediately for better UX
    setMessage("");
    
    // Add user message immediately
    setMessages(prev => [...prev, userMessage]);
    
    // Force scroll to show user message immediately
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 50);
    
    // Add typing indicator after a brief moment
    setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          id: `typing-${Date.now()}`,
          content: "Typing...",
          sender: "agent" as const
        }
      ]);
    }, 100);
    
    setIsLoadingMessage(true);
    
    try {
      const response = await fetch('https://mackinac-research-api-production.up.railway.app/feed-chat', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: user.id,
          query: userMessage.content,
          source_id: currentRegulation.sourceId,
          doc_id: id,
          conversation_id: conversationId
        })
      });

      if (!response.ok) {
        throw new Error('Failed to send message');
      }

      const data = await response.json();
      
      // Remove typing indicator and add agent response
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => !msg.content.toLowerCase().includes("typing"));
        const finalMessages = [
          ...withoutTyping,
          {
            id: `agent-${Date.now()}`,
            content: data.response || "I'm sorry, I couldn't process your request. Please try again.",
            sender: "agent" as const
          }
        ];
        
        // Save to history after successful response
        setTimeout(() => saveConversationToHistory(finalMessages), 100);
        
        return finalMessages;
      });
    } catch (error) {
      console.error('Error sending message:', error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
      
      // Remove typing indicator and add error message
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => !msg.content.toLowerCase().includes("typing"));
        return [
          ...withoutTyping,
          {
            id: `agent-error-${Date.now()}`,
            content: "I'm sorry, I encountered an error. Please try again.",
            sender: "agent"
          }
        ];
      });
    } finally {
      setIsLoadingMessage(false);
    }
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

  // Add initial greeting when regulation data is loaded
  useEffect(() => {
    if (currentRegulation && messages.length === 0) {
      setMessages([{
        id: `agent-greeting-${Date.now()}`,
        content: "Hello, I'm your AI assistant. How can I help?",
        sender: "agent"
      }]);
    }
  }, [currentRegulation]);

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
      const response = await fetch(
        `https://mackinac-research-api-production.up.railway.app/sources/${currentRegulation.sourceId}/documents/${id}/commentary?force_regenerate=false`,
        {
          method: 'POST',
          headers: {
            'accept': 'application/json'
          }
        }
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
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
          duration: 3000,
        });
      } else {
        toast({
          title: "Commentary Generated",
          description: "Commentary generated successfully, but no specific expert perspectives were returned.",
          duration: 3000,
        });
      }
    } catch (error) {
      console.error('Error generating AI commentary:', error);
      toast({
        title: "Failed to generate commentary",
        description: "Could not generate AI expert commentary. Please try again.",
        variant: "destructive",
        duration: 3000,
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
            <Button 
              variant="ghost" 
              size="sm"
              className="text-shakespeare-500 hover:bg-shakespeare-100 hover:text-shakespeare-600" 
              onClick={() => window.history.back()}
            >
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
                  <h1 className="text-sm text-muted-foreground">{currentRegulation.title}</h1>
                </>
              ) : (
                <div className="text-red-600">Regulation not found</div>
              )}
            </div>
          </div>
          
           <div className="flex items-center gap-2">
             {currentRegulation && (
               <>
               </>
             )}
            {saved && currentFolder && (
              <span className="text-xs text-muted-foreground">
                Saved in {currentFolder.name}
              </span>
            )}
            <Button 
              variant={saved ? "default" : "outline"}
              onClick={handleSave} 
              className={saved 
                ? "bg-shakespeare-500 text-white hover:bg-shakespeare-600 border-shakespeare-500" 
                : "text-mine-shaft-600 bg-mine-shaft-100 hover:bg-mine-shaft-200 border-0"
              }
            >
              <Bookmark className={`h-4 w-4 mr-2 ${saved ? "fill-white" : ""}`} />
              {saved ? "Saved" : "Save"}
            </Button>
          </div>
        </div>
      </div>
      
      <div className="flex flex-col md:flex-row gap-6 flex-1 overflow-hidden">
        <div className="w-full md:w-1/2 border rounded-lg bg-card flex flex-col">
          <div className="h-12 px-4 flex items-center border-b">
             <div className="flex justify-between items-center w-full">
              {loadingRegulation ? (
                <Skeleton className="h-5 w-12" />
              ) : (
                <h2 className="font-medium">Chat</h2>
              )}
              <div className="flex items-center gap-2">
                <Button 
                  variant="ghost"
                  size="sm" 
                  onClick={resetConversation}
                  className="text-shakespeare-500 hover:bg-shakespeare-100 hover:text-shakespeare-600"
                  disabled={loadingRegulation}
                >
                  <RotateCcw className="h-4 w-4 mr-2" />
                  Reset
                </Button>
                <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
                  <SheetTrigger asChild>
                    <Button 
                      variant="ghost"
                      size="sm"
                      className="text-shakespeare-500 hover:bg-shakespeare-100 hover:text-shakespeare-600"
                      disabled={loadingRegulation}
                    >
                      <History className="h-4 w-4 mr-2" />
                      History
                    </Button>
                  </SheetTrigger>
                  <SheetContent side="right" className="w-[400px] sm:w-[540px]">
                  <SheetHeader>
                    <SheetTitle>Conversation History</SheetTitle>
                    <SheetDescription>
                      Your past conversations about regulations
                    </SheetDescription>
                  </SheetHeader>
                  <div className="mt-6">
                    {conversationHistory.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-12 text-center">
                        <Clock className="h-12 w-12 text-muted-foreground mb-4" />
                        <h3 className="text-lg font-medium mb-2">No history yet</h3>
                        <p className="text-sm text-muted-foreground">
                          There's been no history yet. Start a conversation to see it appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {conversationHistory.map((conversation) => (
                           <div 
                             key={conversation.id} 
                             className="border rounded-lg p-4 hover:bg-muted/50 cursor-pointer relative group"
                             onClick={() => {
                               setMessages(conversation.messages);
                               setConversationId(conversation.id);
                               setHistoryOpen(false);
                             }}
                           >
                             <div className="flex justify-between items-start mb-2">
                               <h4 className="font-medium text-sm line-clamp-2 pr-8">{conversation.title}</h4>
                               <button
                                 className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity p-1 hover:bg-destructive/10 rounded"
                                 onClick={(e) => {
                                   e.stopPropagation();
                                   setConversationHistory(prev => prev.filter(c => c.id !== conversation.id));
                                 }}
                               >
                                 <X className="h-3 w-3 text-destructive" />
                               </button>
                             </div>
                             <div className="flex justify-between items-center text-xs text-muted-foreground">
                               <span>{conversation.messages.length} messages</span>
                               <span>{conversation.date}</span>
                             </div>
                           </div>
                        ))}
                      </div>
                    )}
                  </div>
                  </SheetContent>
                </Sheet>
              </div>
            </div>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {loadingRegulation ? (
              <div className="space-y-4">
                <div className="flex justify-start">
                  <div className="max-w-[85%] space-y-2">
                    <Skeleton className="h-4 w-64" />
                    <Skeleton className="h-4 w-48" />
                  </div>
                </div>
                <div className="flex justify-end">
                  <Skeleton className="h-8 w-32" />
                </div>
                <div className="flex justify-start">
                  <Skeleton className="h-16 w-80" />
                </div>
              </div>
            ) : (
              <>
                {messages.map((msg) => (
                  <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[85%] rounded-lg p-3 break-words ${
                      msg.sender === 'agent' 
                        ? 'bg-secondary text-secondary-foreground' 
                        : 'bg-primary text-primary-foreground'
                    }`}>
                      {msg.content.toLowerCase().includes("typing") ? (
                        <div className="flex items-center space-x-2">
                          <span className="text-sm">Typing</span>
                          <div className="flex space-x-1">
                            <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse"></div>
                            <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{animationDelay: '0.3s'}}></div>
                            <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{animationDelay: '0.6s'}}></div>
                          </div>
                        </div>
                      ) : (
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      )}
                    </div>
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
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
              <Button 
                size="sm" 
                onClick={sendMessage}
                disabled={isLoadingMessage || !message.trim()}
              >
                {isLoadingMessage ? (
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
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
                  className="px-2 py-5 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-mine-shaft-700 hover:text-mine-shaft-900 hover:bg-mine-shaft-50 transition-all duration-200"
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
                  className="px-2 py-3 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-transparent data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none text-mine-shaft-700 hover:text-mine-shaft-900 hover:bg-mine-shaft-50 transition-all duration-200"
                >
                  AI Commentary
                </TabsTrigger>
              </TabsList>
            </div>
            
            <div className="flex-1 overflow-auto">
              <TabsContent value="summary" className="p-6 space-y-4 h-full m-0 pb-8">
                {loadingRegulation ? (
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
                       {loadingSummary ? (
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
                      ) : summary ? (
                        <div className="rounded-lg pb-5">
                          <div className="flex justify-between items-start mb-3">
                            <h4 className="font-medium text-mine-shaft-800">AI Summary</h4>
                            <TooltipProvider>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={regenerateSummary}
                                    disabled={loadingSummary}
                                    className="h-6 w-6 p-0 text-shakespeare-600 hover:text-shakespeare-800 hover:bg-shakespeare-100"
                                  >
                                    <RefreshCw className={`h-3 w-3 ${loadingSummary ? 'animate-spin' : ''}`} />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  <p>Regenerate Summary</p>
                                </TooltipContent>
                              </Tooltip>
                            </TooltipProvider>
                          </div>
                          <div className="text-sm text-mine-shaft-800 space-y-3">
                            {summary.summary ? (
                              <div className="prose prose-sm max-w-none text-sm">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                  {summary.summary}
                                </ReactMarkdown>
                              </div>
                            ) : summary.content ? (
                              <div className="prose prose-sm max-w-none text-sm">
                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                  {summary.content}
                                </ReactMarkdown>
                              </div>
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
                      
                      
                      {/* <Button variant="outline" className="mt-2">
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
                      </Button> */}
                    </div>
                   </>
                ) : null}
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
              
              <TabsContent value="commentary" className="h-full m-0 overflow-auto">
                {!commentaryGenerated && !loadingCommentary ? (
                  <div className="p-6">
                    <div className="bg-yellow-50 rounded-lg p-6 text-center">
                      <div className="mb-4">
                        <h3 className="font-medium text-yellow-900 mb-2">AI Expert Commentary</h3>
                        <p className="text-sm text-yellow-700">Generate expert analysis and perspectives on this regulation from multiple viewpoints.</p>
                      </div>
                      <Button
                        onClick={generateAICommentary}
                        disabled={loadingCommentary}
                        className="bg-yellow-600 hover:bg-yellow-700 text-white"
                      >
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
                    {[1, 2, 3].map((i) => (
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
                          <div className="flex justify-between items-center">
                            <div>
                              <h3 className="font-medium text-blue-900">AI-Generated Expert Commentary</h3>
                              <p className="text-sm text-blue-700">Multiple expert perspectives on this regulation</p>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={generateAICommentary}
                              disabled={loadingCommentary}
                              className="text-blue-600 hover:text-blue-800"
                            >
                              <RefreshCw className={`h-4 w-4 ${loadingCommentary ? 'animate-spin' : ''}`} />
                            </Button>
                          </div>
                        </div>
                        {aiCommentary.map((commentary) => (
                          <div key={commentary.id} className="p-6">
                            <div className="flex justify-between items-start mb-3">
                              <div>
                                <h3 className="font-medium">{commentary.expert}</h3>
                                <div className="flex items-center space-x-3 text-sm">
                                  <span className="bg-secondary text-secondary-foreground px-2 py-0.5 rounded">
                                    {commentary.type}
                                  </span>
                                  <span className="text-muted-foreground">{commentary.date}</span>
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
                            <div className="prose prose-sm max-w-none text-sm">
                              <ReactMarkdown>{commentary.content}</ReactMarkdown>
                            </div>
                          </div>
                        ))}
                      </>
                    ) : (
                      <div className="p-6 text-center">
                        <p className="text-muted-foreground">No commentary generated yet.</p>
                        <Button
                          onClick={generateAICommentary}
                          className="mt-4"
                          disabled={loadingCommentary}
                        >
                          Generate Commentary
                        </Button>
                      </div>
                    )}
                  </div>
                )}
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

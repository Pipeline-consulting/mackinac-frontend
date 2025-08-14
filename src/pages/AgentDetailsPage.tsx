import { useParams } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Send, Bot, Save, Check, ChevronsUpDown, Plus, Edit, Trash2, ChevronDown, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Skeleton } from "../components/ui/skeleton";
import { toast } from "../hooks/use-toast";
import { useAuth } from "../contexts/AuthContext";
import { SystemAgent, CommentaryAgent, CommentaryAgentsResponse } from "../types";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../components/ui/accordion";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { cn } from "../lib/utils";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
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
  
  // Document selection state
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<any>(null);
  const [openDocumentSelect, setOpenDocumentSelect] = useState(false);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  

  // State for agent data
  const [agent, setAgent] = useState<SystemAgent | null>(null);
  const [loading, setLoading] = useState(true);
  
  // State for agent instructions and commentary data
  const [instructions, setInstructions] = useState("");
  const [description, setDescription] = useState("");
  
  // Commentary agents state
  const [commentaryAgents, setCommentaryAgents] = useState<CommentaryAgent[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  
  // Create commentary agent dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentDescription, setNewAgentDescription] = useState("");
  const [newAgentInstructions, setNewAgentInstructions] = useState("");
  const [creatingAgent, setCreatingAgent] = useState(false);
  
  // Tab state
  const [activeTab, setActiveTab] = useState<'system' | 'commentary'>('system');
  
  // State for editing fields
  const [agentName, setAgentName] = useState("");
  const [originalValues, setOriginalValues] = useState({
    name: "",
    description: "",
    instructions: ""
  });
  
  // State for save button handling
  const [isSaving, setIsSaving] = useState(false);
  const [recentlySaved, setRecentlySaved] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [hasChanges, setHasChanges] = useState(false);
  

  // Generate conversation ID on component mount
  useEffect(() => {
    // Generate a unique conversation ID using timestamp and random string
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
  }, []);

  // Auto scroll to bottom when new messages arrive (only if user is near bottom)
  useEffect(() => {
    const scrollContainer = messagesEndRef.current?.parentElement;
    if (scrollContainer) {
      const isNearBottom = scrollContainer.scrollTop + scrollContainer.clientHeight >= scrollContainer.scrollHeight - 100;
      if (isNearBottom) {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, [messages]);

  // Clear chat when document selection changes
  useEffect(() => {
    if (selectedDocument && agent) {
      // Generate new conversation ID
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      const newConversationId = `conv_${timestamp}_${randomStr}`;
      setConversationId(newConversationId);
      
      // Clear previous messages and add new greeting with document context
      setMessages([{
        id: `agent-greeting-${Date.now()}`,
        content: `Hello! I'm ${agent.name}. I'm ready to help you with "${selectedDocument.title}" from ${selectedDocument.sourceName}. How can I assist you today?`,
        sender: "agent"
      }]);
    }
  }, [selectedDocument?.id, agent?.id]);

  // Commentary agents CRUD functions - moved here to be available in useEffect
  const fetchCommentaryAgents = useCallback(async () => {
    if (!agent?.source_id) {
      console.log('No source_id available for agent:', agent);
      return;
    }

    setLoadingCommentary(true);
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/sources/${agent.source_id}/commentary-agents`, {
        headers: { 'accept': 'application/json' }
      });
      
      if (response.ok) {
        const data: CommentaryAgentsResponse = await response.json();
        console.log('Fetched commentary agents:', data.agents);
        setCommentaryAgents(data.agents || []);
      } else {
        console.error('Failed to fetch commentary agents:', response.status, await response.text());
      }
    } catch (error) {
      console.error('Error fetching commentary agents:', error);
      toast({
        title: "Error",
        description: "Failed to load commentary agents.",
        variant: "destructive",
      });
    } finally {
      setLoadingCommentary(false);
    }
  }, [agent?.source_id, toast]);

  // Clear chat when instructions are updated (via save)
  const clearChatAfterSave = () => {
    if (selectedDocument && agent) {
      // Generate new conversation ID for fresh context
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      const newConversationId = `conv_${timestamp}_${randomStr}`;
      setConversationId(newConversationId);
      
      // Clear messages and add fresh greeting
      setMessages([{
        id: `agent-greeting-${Date.now()}`,
        content: `Hello! I'm ${agent.name} with updated instructions. I'm ready to help you with "${selectedDocument.title}" from ${selectedDocument.sourceName}. How can I assist you today?`,
        sender: "agent"
      }]);
    }
  };

  // Fetch documents from agent's specific source
  const fetchDocuments = async (agentSourceId: string) => {
    setLoadingDocuments(true);
    try {
      // Fetch documents only from the agent's associated source
      const documentsResponse = await fetch(
        `https://mackinac-research-api-production.up.railway.app/sources/${agentSourceId}/documents?page=1&page_size=100`,
        { headers: { 'accept': 'application/json' } }
      );
      
      if (!documentsResponse.ok) {
        throw new Error('Failed to fetch documents');
      }
      
      const documentsData = await documentsResponse.json();
      const sourceDocuments: any[] = [];
      
      if (documentsData && documentsData.documents && Array.isArray(documentsData.documents)) {
        // Also fetch source name for display
        const sourcesResponse = await fetch('https://mackinac-research-api-production.up.railway.app/sources', {
          headers: { 'accept': 'application/json' }
        });
        
        let sourceName = 'Unknown Source';
        if (sourcesResponse.ok) {
          const sourcesData = await sourcesResponse.json();
          const source = sourcesData.sources.find((s: any) => s.id === agentSourceId);
          if (source) {
            sourceName = source.name;
          }
        }
        
        documentsData.documents.forEach((doc: any) => {
          // Access the nested content object
          const content = doc.content || {};
          
          // Create a better title
          let title = 'Untitled Document';
          if (content.title && content.title !== 'undefined') {
            title = content.title;
          } else if (content.section_number) {
            title = `Section ${content.section_number}`;
          } else if (content.chapter) {
            title = `Chapter ${content.chapter}`;
          } else if (doc.title) {
            title = doc.title;
          }

          // Better description handling
          let description = 'Regulatory content';
          if (typeof content.content === 'string') {
            const cleanContent = content.content.replace(/\s+/g, ' ').trim();
            description = cleanContent.length > 200 ? cleanContent.substring(0, 200) + '...' : cleanContent;
          }

          sourceDocuments.push({
            id: content._id || doc.id || Math.random().toString(),
            title: title,
            description: description,
            regulationId: content.section_number || content._id || doc.id,
            sourceId: agentSourceId,
            sourceName: sourceName,
            content: content
          });
        });
      }
      
      setDocuments(sourceDocuments);
    } catch (error) {
      console.error('Error fetching documents:', error);
      toast({
        title: "Error",
        description: "Failed to load documents.",
        variant: "destructive",
      });
    } finally {
      setLoadingDocuments(false);
    }
  };

  // Fetch agent data
  useEffect(() => {
    const fetchAgent = async () => {
      if (!id) return;
      
      try {
        const response = await fetch('https://mackinac-research-api-production.up.railway.app/agents/system_admin', {
          headers: {
            'accept': 'application/json'
          }
        });

        if (response.ok) {
          const data = await response.json();
          const foundAgent = data.agents.find((a: SystemAgent) => a.id === id);
          
          if (foundAgent) {
            setAgent(foundAgent);
            setInstructions(foundAgent.instructions || "");
            setAgentName(foundAgent.name || "");
            setDescription(foundAgent.description || "");
            
            // Store original values for cancel functionality
            setOriginalValues({
              name: foundAgent.name || "",
              description: foundAgent.description || "",
              instructions: foundAgent.instructions || ""
            });
            
            // Add initial greeting message
            setMessages([{
              id: `agent-greeting-${Date.now()}`,
              content: `Hello! I'm ${foundAgent.name}. ${foundAgent.description} How can I assist you today?`,
              sender: "agent"
            }]);

            // Fetch documents for this agent's source
            if (foundAgent.source_id) {
              fetchDocuments(foundAgent.source_id);
            }
          } else {
            toast({
              title: "Error",
              description: "Agent not found.",
              variant: "destructive",
            });
          }
        }
      } catch (error) {
        console.error('Error fetching agent:', error);
        toast({
          title: "Error",
          description: "Failed to load agent details.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchAgent();
  }, [id]);

  // Fetch commentary agents when agent is loaded
  useEffect(() => {
    if (agent?.source_id) {
      console.log('Fetching commentary agents for source_id:', agent.source_id);
      fetchCommentaryAgents();
    } else {
      console.log('Agent or source_id not available yet:', { agent: !!agent, source_id: agent?.source_id });
    }
  }, [agent?.source_id, fetchCommentaryAgents]);

  // Check for changes to enable/disable save button
  useEffect(() => {
    const currentValues = {
      name: agentName,
      description: description,
      instructions: instructions
    };
    
    const hasChanged = JSON.stringify(currentValues) !== JSON.stringify(originalValues);
    setHasChanges(hasChanged);
  }, [agentName, description, instructions, originalValues]);

  // Auto-clear recently saved state
  useEffect(() => {
    if (recentlySaved) {
      const timer = setTimeout(() => {
        setRecentlySaved(false);
      }, 2000);
      
      return () => clearTimeout(timer);
    }
  }, [recentlySaved]);


  if (loading) {
    return (
      <div className="p-6 space-y-6">
        {/* Header Skeleton */}
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
          <Skeleton className="h-10 w-24" />
        </div>

        {/* Two-column Grid Skeleton */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Column - Instructions/Commentary Skeleton */}
          <div className="space-y-4">
            {/* Tab Navigation Skeleton */}
            <div className="flex space-x-2">
              <Skeleton className="h-10 w-24" />
              <Skeleton className="h-10 w-24" />
            </div>
            
            {/* Content Area Skeleton */}
            <div className="space-y-4">
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
              <Skeleton className="h-32 w-full" />
            </div>
          </div>

          {/* Right Column - Chat Skeleton */}
          <div className="space-y-4">
            {/* Document Selector Skeleton */}
            <Skeleton className="h-10 w-full" />
            
            {/* Chat Messages Area Skeleton */}
            <div className="space-y-4 min-h-[400px]">
              {/* Agent Message */}
              <div className="flex gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-16 w-3/4" />
              </div>
              
              {/* User Message */}
              <div className="flex gap-3 justify-end">
                <Skeleton className="h-12 w-2/3" />
                <Skeleton className="h-10 w-10 rounded-full" />
              </div>
              
              {/* Another Agent Message */}
              <div className="flex gap-3">
                <Skeleton className="h-10 w-10 rounded-full" />
                <Skeleton className="h-20 w-4/5" />
              </div>
            </div>
            
            {/* Message Input Skeleton */}
            <div className="flex gap-2">
              <Skeleton className="h-10 flex-1" />
              <Skeleton className="h-10 w-10" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!agent) {
    return <div className="p-6">Agent not found</div>;
  }
  
  
  const sendMessage = async () => {
    if (!message.trim() || !agent || !user?.id || isLoadingMessage || !selectedDocument) return;
    
    const userMessage = {
      id: `user-${Date.now()}`,
      content: message,
      sender: "user" as const
    };
    
    // Add user message and typing indicator
    setMessages(prev => [
      ...prev, 
      userMessage,
      {
        id: `typing-${Date.now()}`,
        content: "typing...",
        sender: "agent" as const
      }
    ]);
    
    // Clear input and set loading
    setMessage("");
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
          source_id: selectedDocument.sourceId,
          doc_id: selectedDocument.id,
          conversation_id: conversationId
        })
      });

      if (!response.ok) {
        throw new Error('Failed to send message');
      }

      const data = await response.json();
      
      // Remove typing indicator and add agent response
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => !msg.content.includes("typing..."));
        return [
          ...withoutTyping,
          {
            id: `agent-${Date.now()}`,
            content: data.response || "I'm sorry, I couldn't process your request. Please try again.",
            sender: "agent"
          }
        ];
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
        const withoutTyping = prev.filter(msg => !msg.content.includes("typing..."));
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

  const handleSaveChanges = async () => {
    if (!agent || !hasChanges) return;
    
    setIsSaving(true);
    setRecentlySaved(false);
    
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/agents/${agent.id}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: agentName,
          instructions: instructions,
          description: description
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update agent');
      }

      // Update original values after successful save
      setOriginalValues({
        name: agentName,
        description: description,
        instructions: instructions
      });

      // Set last saved timestamp
      setLastSavedAt(new Date());
      setRecentlySaved(true);

      toast({
        title: "Success",
        description: "Agent updated successfully."
      });

      // Clear chat to test updated instructions with fresh context
      clearChatAfterSave();
    } catch (error) {
      console.error('Error saving agent:', error);
      toast({
        title: "Error",
        description: "Failed to save agent changes.",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };
  


  // Create commentary agent function
  const createCommentaryAgent = async () => {
    if (!agent?.source_id || !user?.id) {
      toast({
        title: "Error",
        description: "Missing required information (source ID or user ID).",
        variant: "destructive",
      });
      return;
    }

    if (!newAgentName.trim()) {
      toast({
        title: "Validation Error",
        description: "Agent name is required.",
        variant: "destructive",
      });
      return;
    }

    if (!newAgentInstructions.trim()) {
      toast({
        title: "Validation Error", 
        description: "Agent instructions are required.",
        variant: "destructive",
      });
      return;
    }

    setCreatingAgent(true);
    
    const payload = {
      name: newAgentName.trim(),
      description: newAgentDescription.trim() || newAgentInstructions.substring(0, 100) + "...",
      instructions: newAgentInstructions.trim(),
      source_id: agent.source_id,
      user_id: user.id
    };
    console.log('Creating commentary agent with payload:', payload);
    
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/commentary-agents`, {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      console.log('Create agent response status:', response.status);
      
      if (response.ok) {
        console.log('Commentary agent created successfully');
        
        // Reset form
        setNewAgentName("");
        setNewAgentDescription("");
        setNewAgentInstructions("");
        setCreateDialogOpen(false);
        
        // Refresh the list
        await fetchCommentaryAgents();
        
        toast({
          title: "Success",
          description: "Commentary agent created successfully.",
        });
      } else {
        const errorText = await response.text();
        console.error('Create agent failed:', { status: response.status, error: errorText });
        throw new Error(`Failed to create commentary agent: ${response.status}`);
      }
    } catch (error) {
      console.error('Error creating commentary agent:', error);
      toast({
        title: "Error",
        description: "Failed to create commentary agent.",
        variant: "destructive",
      });
    } finally {
      setCreatingAgent(false);
    }
  };

  // Other commentary agents CRUD functions
  const updateCommentaryAgent = async (agentId: string) => {
    const commentaryAgent = commentaryAgents.find(a => a.id === agentId);
    if (!commentaryAgent || !commentaryAgent.name.trim() || !commentaryAgent.instructions.trim()) {
      return; // Don't save if required fields are empty
    }

    console.log('Updating commentary agent:', { agentId, commentaryAgent });
    const url = `https://mackinac-research-api-production.up.railway.app/commentary-agents/${agentId}`;
    console.log('PUT request URL:', url);

    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: commentaryAgent.name,
          description: commentaryAgent.instructions.substring(0, 100) + "...",
          instructions: commentaryAgent.instructions
        })
      });

      console.log('PUT response status:', response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error('PUT request failed:', { status: response.status, error: errorText });
        throw new Error(`Failed to update commentary agent: ${response.status} ${errorText}`);
      }
      console.log('Commentary agent updated successfully');
      // Don't show toast for auto-save, just silently update
    } catch (error) {
      console.error('Error updating commentary agent:', error);
      // Could optionally show a subtle error indicator
    }
  };

  const deleteCommentaryAgent = async (agentId: string) => {
    if (!window.confirm("Are you sure you want to delete this commentary agent?")) return;

    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/commentary-agents/${agentId}`, {
        method: 'DELETE',
        headers: { 'accept': 'application/json' }
      });

      if (response.ok) {
        toast({
          title: "Success",
          description: "Commentary agent deleted successfully."
        });
        fetchCommentaryAgents();
      } else {
        throw new Error('Failed to delete commentary agent');
      }
    } catch (error) {
      console.error('Error deleting commentary agent:', error);
      toast({
        title: "Error",
        description: "Failed to delete commentary agent.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 h-screen flex flex-col max-h-screen">
      <div className="flex justify-between items-center mb-6 flex-shrink-0">
        <div className="flex-1">
          <h1 className="text-2xl text-mine-shaft-800 mb-2">AI Agent: {agentName}</h1>
          
        </div>
        
        <div className="flex items-center gap-4">
          {/* Last saved indicator */}
          {lastSavedAt && (
            <span className="text-sm text-muted-foreground">
              Last saved: {lastSavedAt.toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric',
                ...(lastSavedAt.toDateString() !== new Date().toDateString() && { year: 'numeric' })
              })} at {lastSavedAt.toLocaleTimeString('en-US', { 
                hour: 'numeric', 
                minute: '2-digit',
                hour12: true 
              })}
            </span>
          )}
          
          {/* Save button with enhanced states */}
          <Button 
            variant={hasChanges ? "default" : "secondary"}
            size="sm" 
            onClick={handleSaveChanges}
            disabled={!hasChanges || isSaving}
            className={cn(
              "transition-all duration-200",
              !hasChanges && "opacity-60",
              recentlySaved && "bg-green-600 hover:bg-green-700"
            )}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                Saving...
              </>
            ) : recentlySaved ? (
              <>
                <Check className="h-4 w-4 mr-1" />
                Saved!
              </>
            ) : hasChanges ? (
              <>
                <Save className="h-4 w-4 mr-1" />
                Save Changes
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-1" />
                No changes
              </>
            )}
          </Button>
        </div>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0">
        <div className="border rounded-lg bg-card flex flex-col min-h-0">
          <div className="w-full h-full flex flex-col min-h-0">
            {/* Custom Tab Headers */}
            <div className="border-b flex-shrink-0">
              <div className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
                <button
                  onClick={() => setActiveTab('system')}
                  className={`px-2 relative h-12 border-none bg-transparent cursor-pointer transition-colors ${
                    activeTab === 'system' 
                      ? 'border-b-2 border-primary text-primary' 
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  style={{ borderBottomWidth: activeTab === 'system' ? '2px' : '0px' }}
                >
                  Instructions
                </button>
                <button
                  onClick={() => setActiveTab('commentary')}
                  className={`px-2 relative h-12 border-none bg-transparent cursor-pointer transition-colors ${
                    activeTab === 'commentary' 
                      ? 'border-b-2 border-primary text-primary' 
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                  style={{ borderBottomWidth: activeTab === 'commentary' ? '2px' : '0px' }}
                >
                  Commentary
                </button>
              </div>
            </div>
            
            {/* Instructions Tab Content */}
            {activeTab === 'system' && (
              <div className="flex-1 flex flex-col min-h-0">
                <Textarea 
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="flex-1 min-h-0 p-4 resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent"
                  placeholder="Enter instructions for the AI agent..."
                />
              </div>
            )}
            
            {/* Commentary Tab Content */}
            {activeTab === 'commentary' && (
              <div className="flex-1 flex flex-col min-h-0">
                <div className="flex justify-between items-center px-4 py-3 border-b">
                  <h3 className="text-sm font-medium">Commentary Prompts</h3>
                  <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm" variant="outline">
                        <Plus className="h-4 w-4 mr-2" />
                        Add Prompt
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-md">
                      <DialogHeader>
                        <DialogTitle>Create Commentary Agent</DialogTitle>
                        <DialogDescription>
                          Create a new commentary agent for analyzing regulations.
                        </DialogDescription>
                      </DialogHeader>
                      
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm font-medium text-gray-700 mb-1 block">Name</label>
                          <Input 
                            value={newAgentName}
                            onChange={(e) => setNewAgentName(e.target.value)}
                            placeholder="e.g., Legal Expert, Policy Analyst..."
                            className="w-full"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 mb-1 block">Description (Optional)</label>
                          <Input 
                            value={newAgentDescription}
                            onChange={(e) => setNewAgentDescription(e.target.value)}
                            placeholder="Brief description of this agent's role..."
                            className="w-full"
                          />
                        </div>
                        <div>
                          <label className="text-sm font-medium text-gray-700 mb-1 block">Instructions</label>
                          <Textarea 
                            value={newAgentInstructions}
                            onChange={(e) => setNewAgentInstructions(e.target.value)}
                            placeholder="Enter the detailed instructions for this commentary agent..."
                            className="min-h-[120px] w-full resize-none"
                          />
                        </div>
                      </div>
                      
                      <DialogFooter>
                        <Button 
                          variant="outline" 
                          onClick={() => setCreateDialogOpen(false)}
                          disabled={creatingAgent}
                        >
                          Cancel
                        </Button>
                        <Button 
                          onClick={createCommentaryAgent}
                          disabled={creatingAgent || !newAgentName.trim() || !newAgentInstructions.trim()}
                        >
                          {creatingAgent ? "Creating..." : "Create Agent"}
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4">
                  {loadingCommentary ? (
                    <div className="text-center py-8 text-muted-foreground">
                      Loading commentary agents...
                    </div>
                  ) : (
                    <Accordion type="single" collapsible className="w-full">
                      {commentaryAgents.map((agent) => (
                        <AccordionItem key={agent.id} value={agent.id} className="border border-gray-200 rounded-lg mb-3">
                          <AccordionTrigger className="px-4 py-3 hover:no-underline">
                            <div className="flex items-center justify-between w-full">
                              <span className="font-medium text-left">{agent.name}</span>
                              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteCommentaryAgent(agent.id);
                                  }}
                                  className="h-6 w-6 p-0 hover:bg-destructive/10 hover:text-destructive"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                                <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                              </div>
                            </div>
                          </AccordionTrigger>
                          <AccordionContent className="px-4 pb-4">
                            <div className="space-y-3">
                              <div>
                                <label className="text-sm font-medium text-gray-700 mb-1 block">Title</label>
                                <Input 
                                  value={agent.name}
                                  onChange={(e) => {
                                    const updatedName = e.target.value;
                                    setCommentaryAgents(prev => 
                                      prev.map(a => a.id === agent.id ? { ...a, name: updatedName } : a)
                                    );
                                  }}
                                  onBlur={() => {
                                    // Auto-save on blur
                                    updateCommentaryAgent(agent.id);
                                  }}
                                  placeholder="Enter title..."
                                  className="w-full"
                                />
                              </div>
                              <div>
                                <label className="text-sm font-medium text-gray-700 mb-1 block">Prompt</label>
                                <Textarea 
                                  value={agent.instructions}
                                  onChange={(e) => {
                                    const updatedInstructions = e.target.value;
                                    setCommentaryAgents(prev => 
                                      prev.map(a => a.id === agent.id ? { ...a, instructions: updatedInstructions } : a)
                                    );
                                  }}
                                  onBlur={() => {
                                    // Auto-save on blur
                                    updateCommentaryAgent(agent.id);
                                  }}
                                  placeholder="Enter commentary prompt..."
                                  className="min-h-[120px] w-full resize-none"
                                />
                              </div>
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  )}
                  
                  {commentaryAgents.length === 0 && !loadingCommentary && (
                    <div className="text-center py-8 text-muted-foreground">
                      No commentary prompts found. Click "Add Prompt" to create one.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        
        <div className="border rounded-lg bg-card flex flex-col min-h-0">
          {/* Document selection dropdown */}
          <div className="border-b p-4 flex-shrink-0">
            <Popover open={openDocumentSelect} onOpenChange={setOpenDocumentSelect}>
              <PopoverTrigger asChild>
                <Button 
                  variant="outline" 
                  role="combobox" 
                  aria-expanded={openDocumentSelect}
                  className="w-full justify-between"
                >
                  <span className="truncate">
                    {selectedDocument ? selectedDocument.title : "Select a document..."}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[400px] p-0">
                <Command>
                  <CommandInput placeholder="Search documents..." />
                  <CommandList>
                    <CommandEmpty>
                      {loadingDocuments ? "Loading documents..." : "No documents found."}
                    </CommandEmpty>
                    <CommandGroup>
                      {documents.map((doc) => (
                        <CommandItem
                          key={doc.id}
                          onSelect={() => {
                            setSelectedDocument(doc);
                            setOpenDocumentSelect(false);
                          }}
                          className="py-3"
                        >
                          <div className="flex items-start space-x-2 w-full">
                            <div className="flex flex-col space-y-1 flex-1">
                              {doc.regulationId && (
                                <span className="text-xs text-muted-foreground">{doc.regulationId}</span>
                              )}
                              <span className="font-medium text-sm">{doc.title}</span>
                              <span className="text-xs text-muted-foreground">{doc.sourceName}</span>
                            </div>
                            <Check
                              className={cn(
                                "h-4 w-4 shrink-0",
                                selectedDocument?.id === doc.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-3 max-w-[80%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                  {msg.sender === 'agent' ? (
                    <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
                      <Bot className="h-5 w-5 text-primary" />
                    </div>
                  ) : (
                    <Avatar className="h-8 w-8 flex-shrink-0">
                      <AvatarFallback className="flex items-center justify-center">
                        U
                      </AvatarFallback>
                    </Avatar>
                  )}
                  
                  <div className={`rounded-lg p-3 max-w-full break-words ${
                    msg.sender === 'agent' 
                      ? 'bg-secondary text-secondary-foreground' 
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    {msg.content === "typing..." ? (
                      <div className="flex items-center space-x-1">
                        <span className="text-sm italic">Typing</span>
                        <div className="flex space-x-1">
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse"></div>
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse" style={{animationDelay: '0.2s'}}></div>
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse" style={{animationDelay: '0.4s'}}></div>
                        </div>
                      </div>
                    ) : (
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          
          <div className="border-t p-3 flex-shrink-0">
            <div className="flex gap-2">
              <Textarea 
                placeholder="Type your message..." 
                className="min-h-[50px] max-h-[120px] resize-none"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <Button 
                onClick={sendMessage} 
                className="shrink-0 self-end"
                disabled={isLoadingMessage || !message.trim() || !selectedDocument}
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
      </div>
    </div>
  );
}

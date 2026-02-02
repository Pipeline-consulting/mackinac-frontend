import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Send, Bot, Save, Check, ChevronsUpDown, Plus, Trash2, Loader2, Edit, ArrowLeft } from "lucide-react";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { Skeleton } from "../components/ui/skeleton";
import { toast } from "../hooks/use-toast";
import { useAuth } from "../contexts/AuthContext";
import { SystemAgent, CommentaryAgent } from "../types";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../components/ui/accordion";
import { Input } from "../components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../components/ui/dialog";
import { cn } from "../lib/utils";
import { RegulationTabs } from "../components/RegulationTabs";
import { VersionControl } from "../components/VersionControl";
import { AgentVersion } from "../types/version";
import { versionControl } from "../utils/versionControl";
import { api } from "../lib/api";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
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
  const [documentSearch, setDocumentSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  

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
  
  // Edit commentary agent dialog state
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<CommentaryAgent | null>(null);
  const [editAgentName, setEditAgentName] = useState("");
  const [editAgentDescription, setEditAgentDescription] = useState("");
  const [editAgentInstructions, setEditAgentInstructions] = useState("");
  const [updatingAgent, setUpdatingAgent] = useState(false);
  
  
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

  // Auto scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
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
      const agents = await api.getSourceCommentaryAgents(agent.source_id);
      console.log('Fetched commentary agents:', agents);
      setCommentaryAgents(agents || []);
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
  }, [agent?.source_id]);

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

  // Fetch documents from agent's specific source with optional search
  const fetchDocuments = async (agentSourceId: string, searchQuery?: string) => {
    setLoadingDocuments(true);
    setIsSearching(!!searchQuery);
    try {
      let documentsData;
      
      if (searchQuery && searchQuery.trim()) {
        // Use search endpoint when there's a search query
        documentsData = await api.searchSourceDocuments(agentSourceId, searchQuery, 1, 100);
      } else {
        // Use regular documents endpoint when no search
        documentsData = await api.getSourceDocuments(agentSourceId, 1, 100);
      }
      
      const sourceDocuments: any[] = [];
      
      if (documentsData && documentsData.documents && Array.isArray(documentsData.documents)) {
        // For now, we'll use a default source name since agents don't have source_name property
        // In a real implementation, you might want to fetch this from the source details
        const sourceName = 'Michigan Administrative Code';
        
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

          // Extract department/bureau info
          const department = content.department || content.bureau || '';
          
          // Extract act description
          const actDescription = content.act_info?.act_description || '';
          
          sourceDocuments.push({
            id: content._id || doc.id || Math.random().toString(),
            title: title + (content.search_score ? ` (Score: ${content.search_score.toFixed(2)})` : ''),
            description: description,
            regulationId: content.section_number || content._id || doc.id,
            sourceId: agentSourceId,
            sourceName: sourceName,
            content: content,
            searchScore: content.search_score,
            department: department,
            actDescription: actDescription
          });
        });
      }
      
      // Sort by search score if searching (highest score first)
      if (searchQuery && searchQuery.trim()) {
        sourceDocuments.sort((a, b) => (b.searchScore || 0) - (a.searchScore || 0));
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
        const agents = await api.getSystemAdminAgents();
        const foundAgent = agents.find((a: SystemAgent) => a.id === id);
          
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
            fetchDocuments(foundAgent.source_id, '');
          }
        } else {
          toast({
            title: "Error",
            description: "Agent not found.",
            variant: "destructive",
          });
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

  // Handle document search with debounce
  useEffect(() => {
    if (!agent?.source_id) return;
    
    const timeoutId = setTimeout(() => {
      fetchDocuments(agent.source_id, documentSearch);
    }, 500); // 500ms debounce

    return () => clearTimeout(timeoutId);
  }, [documentSearch, agent?.source_id]);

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
    
    // Clear input and add user message immediately
    setMessage("");
    setMessages(prev => [...prev, userMessage]);
    
    // Force immediate scroll after user message
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 0);
    
    // Add typing indicator after a brief delay
    setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          id: `typing-${Date.now()}`,
          content: "typing...",
          sender: "agent" as const
        }
      ]);
    }, 100);
    
    setIsLoadingMessage(true);
    
    try {
      const data = await api.feedChat({
        user_id: user.id,
        query: userMessage.content,
        source_id: selectedDocument.sourceId,
        doc_id: selectedDocument.id,
        conversation_id: conversationId
      });
      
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
      const response = await fetch(`https://mackinac-backend-production.up.railway.app/agents/${agent.id}`, {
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

      // Save version before updating original values
      versionControl.saveVersion(agent.id, agentName, description, instructions);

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
        description: "Agent saved & versioned successfully."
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

  const handleVersionRevert = (version: AgentVersion) => {
    // Update all fields with version data
    setAgentName(version.name);
    setDescription(version.description);
    setInstructions(version.instructions);

    // Update original values to reflect the reverted state
    setOriginalValues({
      name: version.name,
      description: version.description,
      instructions: version.instructions
    });

    // Clear any recent save state
    setRecentlySaved(false);
    setLastSavedAt(null);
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
      await api.createCommentaryAgent(payload);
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

    try {
      await api.updateCommentaryAgent(agentId, {
        name: commentaryAgent.name,
        description: commentaryAgent.instructions.substring(0, 100) + "...",
        instructions: commentaryAgent.instructions
      });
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
      await api.deleteCommentaryAgent(agentId);
      toast({
        title: "Success",
        description: "Commentary agent deleted successfully."
      });
      fetchCommentaryAgents();
    } catch (error) {
      console.error('Error deleting commentary agent:', error);
      toast({
        title: "Error",
        description: "Failed to delete commentary agent.",
        variant: "destructive",
      });
    }
  };

  // Check if this is a document generation agent (no source_id)
  const isDocumentGenerationAgent = !agent.source_id;

  // Render simplified layout for document generation agents
  if (isDocumentGenerationAgent) {
    return (
      <div className="p-6 h-screen flex flex-col max-h-screen">
        <div className="flex justify-between items-center mb-6 flex-shrink-0">
          <div className="flex items-center gap-4 flex-1">
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={() => navigate('/agents')}
              className="hover:bg-muted"
            >
              <ArrowLeft className="h-4 w-4 mr-1" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl text-mine-shaft-800 mb-1">AI Agent: {agentName}</h1>
              <p className="text-sm text-muted-foreground">Document Generation Agent - No source required</p>
            </div>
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
        
        {/* Single column layout for document generation agents */}
        <div className="flex-1 min-h-0 max-w-4xl">
          <div className="border rounded-lg bg-card p-6 space-y-6 h-full overflow-y-auto">
            {/* Agent Name */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Agent Name</label>
              <Input 
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                placeholder="Enter agent name..."
                className="w-full"
              />
            </div>
            
            {/* Description */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea 
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Enter agent description..."
                className="min-h-[100px] resize-none"
              />
            </div>
            
            {/* Instructions */}
            <div className="space-y-2 flex-1">
              <label className="text-sm font-medium">Instructions</label>
              <Textarea 
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Enter detailed instructions for the AI agent..."
                className="min-h-[300px] resize-y"
              />
            </div>
            
            {/* Version Control */}
            <div className="border-t pt-6">
              <h3 className="text-sm font-medium mb-4">Version History</h3>
              <VersionControl
                agentId={agent.id}
                currentName={agentName}
                currentDescription={description}
                currentInstructions={instructions}
                onRevert={handleVersionRevert}
                hasUnsavedChanges={hasChanges}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Full layout for agents with source_id (chat-enabled agents)
  return (
    <div className="p-6 h-screen flex flex-col max-h-screen">
      <div className="flex justify-between items-center mb-6 flex-shrink-0">
        <div className="flex items-center gap-4 flex-1">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => navigate('/agents')}
            className="hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          <h1 className="text-2xl text-mine-shaft-800">AI Agent: {agentName}</h1>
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
          <RegulationTabs
            tabs={[
              {
                value: "instructions",
                label: "Instructions", 
                content: (
                <Textarea 
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  className="flex-1 min-h-0 resize-none"
                  placeholder="Enter instructions for the AI agent..."
                />
                )
              },
              {
                value: "commentary",
                label: "Commentary",
                content: (
                  <div className="flex-1 flex flex-col min-h-0 -m-6 -mt-2">
                    <div className="flex justify-between items-center px-6 pt-4 pb-2">
                      <h3 className="text-sm font-medium">Commentary Prompts</h3>
                      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                        <DialogTrigger asChild>
                          <Button size="sm" variant="ghost" className="hover:bg-shakespeare-100 hover:text-shakespeare-900 text-shakespeare-500">
                            <Plus className="h-4 w-4 mr-2" />
                            Add Prompt
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                          <DialogHeader>
                            <DialogTitle>Create Commentary Agent</DialogTitle>
                            <DialogDescription>
                              Create a new commentary agent for analyzing regulations.
                            </DialogDescription>
                          </DialogHeader>
                          
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="text-sm text-mine-shaft-500 mb-1 block">Name</label>
                                <Input 
                                  value={newAgentName}
                                  onChange={(e) => setNewAgentName(e.target.value)}
                                  placeholder="e.g., Legal Expert, Policy Analyst..."
                                  className="w-full"
                                />
                              </div>
                              <div>
                                <label className="text-sm text-mine-shaft-500 mb-1 block">Description (Optional)</label>
                                <Input 
                                  value={newAgentDescription}
                                  onChange={(e) => setNewAgentDescription(e.target.value)}
                                  placeholder="Brief description of this agent's role..."
                                  className="w-full"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="text-sm text-mine-shaft-500 mb-1 block">Instructions</label>
                              <Textarea 
                                value={newAgentInstructions}
                                onChange={(e) => setNewAgentInstructions(e.target.value)}
                                placeholder="Enter the detailed instructions for this commentary agent..."
                                className="min-h-[300px] w-full resize-y"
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
                       
                       {/* Edit Commentary Agent Dialog */}
                       <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
                         <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
                           <DialogHeader>
                             <DialogTitle>Edit Commentary Agent</DialogTitle>
                             <DialogDescription>
                               Update the commentary agent configuration.
                             </DialogDescription>
                           </DialogHeader>
                           
                           <div className="space-y-4">
                             <div className="grid grid-cols-2 gap-4">
                               <div>
                                 <label className="text-sm text-mine-shaft-500 mb-1 block">Name</label>
                                 <Input 
                                   value={editAgentName}
                                   onChange={(e) => setEditAgentName(e.target.value)}
                                   placeholder="Enter agent name..."
                                   className="w-full"
                                 />
                               </div>
                               <div>
                                 <label className="text-sm text-mine-shaft-500 mb-1 block">Description</label>
                                 <Input 
                                   value={editAgentDescription}
                                   onChange={(e) => setEditAgentDescription(e.target.value)}
                                   placeholder="Enter description..."
                                   className="w-full"
                                 />
                               </div>
                             </div>
                             <div>
                               <label className="text-sm text-mine-shaft-500 mb-1 block">Instructions</label>
                               <Textarea 
                                 value={editAgentInstructions}
                                 onChange={(e) => setEditAgentInstructions(e.target.value)}
                                 placeholder="Enter detailed instructions for the commentary agent..."
                                 className="min-h-[300px] w-full resize-y"
                               />
                             </div>
                           </div>
                           
                           <DialogFooter>
                             <Button 
                               variant="outline" 
                               onClick={() => setEditDialogOpen(false)}
                               disabled={updatingAgent}
                             >
                               Cancel
                             </Button>
                             <Button 
                               onClick={async () => {
                                 if (!editingAgent) return;
                                 
                                 setUpdatingAgent(true);
                                 
                                 // Update the agent in state
                                 setCommentaryAgents(prev => 
                                   prev.map(a => a.id === editingAgent.id 
                                     ? { ...a, name: editAgentName, description: editAgentDescription, instructions: editAgentInstructions }
                                     : a
                                   )
                                 );
                                 
                                 // Save to backend
                                 await updateCommentaryAgent(editingAgent.id);
                                 
                                 setUpdatingAgent(false);
                                 setEditDialogOpen(false);
                                 setEditingAgent(null);
                               }}
                               disabled={updatingAgent || !editAgentName.trim() || !editAgentInstructions.trim()}
                             >
                               {updatingAgent ? "Updating..." : "Update Agent"}
                             </Button>
                           </DialogFooter>
                         </DialogContent>
                       </Dialog>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-6">
                      {loadingCommentary ? (
                        <div className="text-center py-8 text-muted-foreground">
                          Loading commentary agents...
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {commentaryAgents.map((agent) => (
                            <div key={agent.id} className="border border-gray-200 rounded-lg p-4">
                              <div className="flex items-center justify-between mb-3">
                                <h4 className="font-medium text-sm">{agent.name}</h4>
                                <div className="flex items-center gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                      setEditingAgent(agent);
                                      setEditAgentName(agent.name);
                                      setEditAgentDescription(agent.description || "");
                                      setEditAgentInstructions(agent.instructions);
                                      setEditDialogOpen(true);
                                    }}
                                    className="h-8"
                                  >
                                    <Edit className="h-3 w-3 mr-1" />
                                    Edit
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => deleteCommentaryAgent(agent.id)}
                                    className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                              <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded text-left">
                                {agent.instructions.length > 100 
                                  ? `${agent.instructions.substring(0, 100)}...` 
                                  : agent.instructions}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {commentaryAgents.length === 0 && !loadingCommentary && (
                        <div className="text-center py-8 text-muted-foreground">
                          No commentary prompts found. Click "Add Prompt" to create one.
                        </div>
                      )}
                    </div>
                  </div>
                )
              },
              {
                value: "versions",
                label: "Version Control",
                content: (
                  <VersionControl
                    agentId={agent.id}
                    currentName={agentName}
                    currentDescription={description}
                    currentInstructions={instructions}
                    onRevert={handleVersionRevert}
                    hasUnsavedChanges={hasChanges}
                  />
                )
              }
            ]}
            defaultValue="instructions"
            className="h-full"
          />
        </div>
        
        <div className="border rounded-lg bg-card flex flex-col min-h-0">
          {/* Document selection dropdown */}
          <div className="p-4 flex-shrink-0">
            <Popover open={openDocumentSelect} onOpenChange={setOpenDocumentSelect}>
              <PopoverTrigger asChild>
                <Button 
                  variant="outline" 
                  role="combobox" 
                  aria-expanded={openDocumentSelect}
                  className="w-full justify-between bg-white hover:bg-mine-shaft-100 hover:text-foreground"
                >
                  <span className="truncate">
                    {selectedDocument ? selectedDocument.title : "Select a document..."}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[500px] p-0">
                <Command filter={() => 1}>
                  <CommandInput 
                    placeholder="Search documents..." 
                    value={documentSearch}
                    onValueChange={setDocumentSearch}
                  />
                  <CommandList>
                    <CommandEmpty>
                      {loadingDocuments ? "Loading documents..." : 
                       isSearching ? `No documents found for "${documentSearch}"` : "No documents found."}
                    </CommandEmpty>
                    <CommandGroup>
                      {documents.map((doc) => (
                        <CommandItem
                          key={doc.id}
                          onSelect={() => {
                            setSelectedDocument(doc);
                            setOpenDocumentSelect(false);
                          }}
                          className="py-3 px-2"
                        >
                          <div className="flex items-start space-x-2 w-full">
                            <Check
                              className={cn(
                                "h-4 w-4 shrink-0",
                                selectedDocument?.id === doc.id ? "opacity-100" : "opacity-0"
                              )}
                            />
                            <div className="flex flex-col space-y-1 flex-1 min-w-0">
                              <span className="font-medium text-sm truncate">{doc.title}</span>
                              {doc.actDescription && (
                                <span className="text-xs text-blue-600 dark:text-blue-400 font-medium truncate">
                                  {doc.actDescription}
                                </span>
                              )}
                              {doc.department && (
                                <span className="text-xs text-muted-foreground truncate">
                                  {doc.department}
                                </span>
                              )}
                              {doc.description && (
                                <span className="text-xs text-muted-foreground line-clamp-2">
                                  {doc.description}
                                </span>
                              )}
                            </div>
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
                className="h-5 resize-none"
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
                className="shrink-0 h-10"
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

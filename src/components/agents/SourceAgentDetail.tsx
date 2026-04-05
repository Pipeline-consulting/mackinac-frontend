import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Send, Bot, Save, Check, ChevronsUpDown, Plus, Trash2, Loader2, Edit } from "lucide-react";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { toast } from "../../hooks/use-toast";
import { useAuth } from "../../contexts/AuthContext";
import { SystemAgent, CommentaryAgent } from "../../types";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Input } from "../ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "../ui/dialog";
import { cn } from "../../lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { VersionControl } from "../VersionControl";
import { AgentVersion } from "../../types/version";
import { versionControl } from "../../utils/versionControl";
import { api } from "../../lib/api";

interface SourceAgentDetailProps {
  agent: SystemAgent;
}

export function SourceAgentDetail({ agent }: SourceAgentDetailProps) {
  const { user } = useAuth();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState<Array<{ id: string; content: string; sender: "user" | "agent" }>>([]);
  const [conversationId, setConversationId] = useState("");
  const [isLoadingMessage, setIsLoadingMessage] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Document selection
  const [documents, setDocuments] = useState<any[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<any>(null);
  const [openDocumentSelect, setOpenDocumentSelect] = useState(false);
  const [loadingDocuments, setLoadingDocuments] = useState(false);
  const [documentSearch, setDocumentSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  // Agent fields
  const [agentName, setAgentName] = useState(agent.name || "");
  const [description, setDescription] = useState(agent.description || "");
  const [instructions, setInstructions] = useState(agent.instructions || "");
  const [originalValues, setOriginalValues] = useState({
    name: agent.name || "", description: agent.description || "", instructions: agent.instructions || ""
  });
  const [isSaving, setIsSaving] = useState(false);
  const [recentlySaved, setRecentlySaved] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  // Commentary agents
  const [commentaryAgents, setCommentaryAgents] = useState<CommentaryAgent[]>([]);
  const [loadingCommentary, setLoadingCommentary] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newAgentName, setNewAgentName] = useState("");
  const [newAgentDescription, setNewAgentDescription] = useState("");
  const [newAgentInstructions, setNewAgentInstructions] = useState("");
  const [creatingAgent, setCreatingAgent] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingAgent, setEditingAgent] = useState<CommentaryAgent | null>(null);
  const [editAgentName, setEditAgentName] = useState("");
  const [editAgentDescription, setEditAgentDescription] = useState("");
  const [editAgentInstructions, setEditAgentInstructions] = useState("");
  const [updatingAgent, setUpdatingAgent] = useState(false);

  // Init
  useEffect(() => {
    const ts = Date.now();
    const rand = Math.random().toString(36).substring(2, 9);
    setConversationId(`conv_${ts}_${rand}`);
    setMessages([{
      id: `agent-greeting-${ts}`,
      content: `Hello! I'm ${agent.name}. ${agent.description} How can I assist you today?`,
      sender: "agent"
    }]);
    if (agent.source_id) fetchDocuments(agent.source_id, '');
  }, []);

  useEffect(() => { messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  useEffect(() => {
    if (selectedDocument) {
      const ts = Date.now();
      const rand = Math.random().toString(36).substring(2, 9);
      setConversationId(`conv_${ts}_${rand}`);
      setMessages([{
        id: `agent-greeting-${ts}`,
        content: `Hello! I'm ${agent.name}. I'm ready to help you with "${selectedDocument.title}" from ${selectedDocument.sourceName}. How can I assist you today?`,
        sender: "agent"
      }]);
    }
  }, [selectedDocument?.id]);

  const fetchCommentaryAgents = useCallback(async () => {
    if (!agent.source_id) return;
    setLoadingCommentary(true);
    try {
      const agents = await api.getSourceCommentaryAgents(agent.source_id);
      setCommentaryAgents(agents || []);
    } catch (error) {
      console.error('Error fetching commentary agents:', error);
      toast({ title: "Error", description: "Failed to load commentary agents.", variant: "destructive" });
    } finally {
      setLoadingCommentary(false);
    }
  }, [agent.source_id]);

  useEffect(() => { if (agent.source_id) fetchCommentaryAgents(); }, [agent.source_id, fetchCommentaryAgents]);

  useEffect(() => {
    setHasChanges(JSON.stringify({ name: agentName, description, instructions }) !== JSON.stringify(originalValues));
  }, [agentName, description, instructions, originalValues]);

  useEffect(() => {
    if (recentlySaved) { const timer = setTimeout(() => setRecentlySaved(false), 2000); return () => clearTimeout(timer); }
  }, [recentlySaved]);

  // Document search debounce
  useEffect(() => {
    if (!agent.source_id) return;
    const timeoutId = setTimeout(() => fetchDocuments(agent.source_id, documentSearch), 500);
    return () => clearTimeout(timeoutId);
  }, [documentSearch, agent.source_id]);

  const fetchDocuments = async (sourceId: string, searchQuery?: string) => {
    setLoadingDocuments(true);
    setIsSearching(!!searchQuery);
    try {
      const documentsData = searchQuery?.trim()
        ? await api.searchSourceDocuments(sourceId, searchQuery, 1, 100)
        : await api.getSourceDocuments(sourceId, 1, 100);
      const sourceDocuments: any[] = [];
      if (documentsData?.documents && Array.isArray(documentsData.documents)) {
        const sourceName = 'Michigan Administrative Code';
        documentsData.documents.forEach((doc: any) => {
          const content = doc.content || {};
          let title = content.title && content.title !== 'undefined' ? content.title
            : content.section_number ? `Section ${content.section_number}`
            : content.chapter ? `Chapter ${content.chapter}` : doc.title || 'Untitled Document';
          let docDescription = 'Regulatory content';
          if (typeof content.content === 'string') {
            const clean = content.content.replace(/\s+/g, ' ').trim();
            docDescription = clean.length > 200 ? clean.substring(0, 200) + '...' : clean;
          }
          sourceDocuments.push({
            id: content._id || doc.id || Math.random().toString(), title: title + (content.search_score ? ` (Score: ${content.search_score.toFixed(2)})` : ''),
            description: docDescription, regulationId: content.section_number || content._id || doc.id,
            sourceId, sourceName, content, searchScore: content.search_score,
            department: content.department || content.bureau || '', actDescription: content.act_info?.act_description || ''
          });
        });
      }
      if (searchQuery?.trim()) sourceDocuments.sort((a, b) => (b.searchScore || 0) - (a.searchScore || 0));
      setDocuments(sourceDocuments);
    } catch (error) {
      console.error('Error fetching documents:', error);
      toast({ title: "Error", description: "Failed to load documents.", variant: "destructive" });
    } finally {
      setLoadingDocuments(false);
    }
  };

  const sendMessage = async () => {
    if (!message.trim() || !user?.id || isLoadingMessage || !selectedDocument) return;
    const userMessage = { id: `user-${Date.now()}`, content: message, sender: "user" as const };
    setMessage("");
    setMessages(prev => [...prev, userMessage]);
    setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" }), 0);
    setTimeout(() => setMessages(prev => [...prev, { id: `typing-${Date.now()}`, content: "typing...", sender: "agent" as const }]), 100);
    setIsLoadingMessage(true);
    try {
      const data = await api.feedChat({ user_id: user.id, query: userMessage.content, source_id: selectedDocument.sourceId, doc_id: selectedDocument.id, conversation_id: conversationId });
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => !msg.content.includes("typing..."));
        return [...withoutTyping, { id: `agent-${Date.now()}`, content: data.response || "I couldn't process your request.", sender: "agent" }];
      });
    } catch (error) {
      console.error('Error sending message:', error);
      setMessages(prev => {
        const withoutTyping = prev.filter(msg => !msg.content.includes("typing..."));
        return [...withoutTyping, { id: `agent-error-${Date.now()}`, content: "I encountered an error. Please try again.", sender: "agent" }];
      });
    } finally {
      setIsLoadingMessage(false);
    }
  };

  const handleSaveChanges = async () => {
    if (!hasChanges) return;
    setIsSaving(true);
    try {
      const response = await fetch(`https://mackinac-backend-production.up.railway.app/agents/${agent.id}`, {
        method: 'PUT', headers: { 'accept': 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: agentName, instructions, description })
      });
      if (!response.ok) throw new Error('Failed to update agent');
      versionControl.saveVersion(agent.id, agentName, description, instructions);
      setOriginalValues({ name: agentName, description, instructions });
      setLastSavedAt(new Date());
      setRecentlySaved(true);
      toast({ title: "Success", description: "Agent saved & versioned successfully." });
      // Clear chat for fresh context
      if (selectedDocument) {
        const ts = Date.now();
        const rand = Math.random().toString(36).substring(2, 9);
        setConversationId(`conv_${ts}_${rand}`);
        setMessages([{ id: `agent-greeting-${ts}`, content: `Hello! I'm ${agentName} with updated instructions. Ready to help with "${selectedDocument.title}".`, sender: "agent" }]);
      }
    } catch (error) {
      console.error('Error saving agent:', error);
      toast({ title: "Error", description: "Failed to save agent changes.", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleVersionRevert = (version: AgentVersion) => {
    setAgentName(version.name);
    setDescription(version.description);
    setInstructions(version.instructions);
    setOriginalValues({ name: version.name, description: version.description, instructions: version.instructions });
    setRecentlySaved(false);
    setLastSavedAt(null);
  };

  const createCommentaryAgentFn = async () => {
    if (!agent.source_id || !user?.id) return;
    if (!newAgentName.trim() || !newAgentInstructions.trim()) {
      toast({ title: "Validation Error", description: "Name and instructions are required.", variant: "destructive" });
      return;
    }
    setCreatingAgent(true);
    try {
      await api.createCommentaryAgent({
        name: newAgentName.trim(), description: newAgentDescription.trim() || newAgentInstructions.substring(0, 100) + "...",
        instructions: newAgentInstructions.trim(), source_id: agent.source_id, user_id: user.id
      });
      setNewAgentName(""); setNewAgentDescription(""); setNewAgentInstructions("");
      setCreateDialogOpen(false);
      await fetchCommentaryAgents();
      toast({ title: "Success", description: "Commentary agent created successfully." });
    } catch (error) {
      console.error('Error creating commentary agent:', error);
      toast({ title: "Error", description: "Failed to create commentary agent.", variant: "destructive" });
    } finally {
      setCreatingAgent(false);
    }
  };

  const updateCommentaryAgentFn = async (agentId: string) => {
    const ca = commentaryAgents.find(a => a.id === agentId);
    if (!ca || !ca.name.trim() || !ca.instructions.trim()) return;
    try {
      await api.updateCommentaryAgent(agentId, { name: ca.name, description: ca.instructions.substring(0, 100) + "...", instructions: ca.instructions });
    } catch (error) {
      console.error('Error updating commentary agent:', error);
    }
  };

  const deleteCommentaryAgentFn = async (agentId: string) => {
    if (!window.confirm("Are you sure you want to delete this commentary agent?")) return;
    try {
      await api.deleteCommentaryAgent(agentId);
      toast({ title: "Success", description: "Commentary agent deleted successfully." });
      fetchCommentaryAgents();
    } catch (error) {
      console.error('Error deleting commentary agent:', error);
      toast({ title: "Error", description: "Failed to delete commentary agent.", variant: "destructive" });
    }
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header with save */}
      <div className="flex items-center justify-between mb-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          {lastSavedAt && (
            <span className="text-xs text-muted-foreground">
              Last saved: {lastSavedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at {lastSavedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
            </span>
          )}
        </div>
        <Button variant={hasChanges ? "default" : "secondary"} size="sm" onClick={handleSaveChanges} disabled={!hasChanges || isSaving}
          className={cn("transition-all duration-200", !hasChanges && "opacity-60", recentlySaved && "bg-green-600 hover:bg-green-700")}>
          {isSaving ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Saving...</>
            : recentlySaved ? <><Check className="h-4 w-4 mr-1" />Saved!</>
            : hasChanges ? <><Save className="h-4 w-4 mr-1" />Save Changes</>
            : <><Save className="h-4 w-4 mr-1" />No changes</>}
        </Button>
      </div>

      <Tabs defaultValue="instructions" className="flex-1 flex flex-col min-h-0">
        <TabsList>
          <TabsTrigger value="instructions">Instructions</TabsTrigger>
          <TabsTrigger value="commentary">Commentary</TabsTrigger>
          <TabsTrigger value="versions">Versions</TabsTrigger>
          <TabsTrigger value="chat">Chat</TabsTrigger>
        </TabsList>

        {/* Instructions */}
        <TabsContent value="instructions" className="flex-1 flex flex-col space-y-4 mt-4 overflow-y-auto">
          <div className="space-y-2">
            <label className="text-sm font-medium">Agent Name</label>
            <Input value={agentName} onChange={e => setAgentName(e.target.value)} placeholder="Enter agent name..." />
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">Description</label>
            <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Enter description..." className="min-h-[80px] resize-none" />
          </div>
          <div className="space-y-2 flex-1">
            <label className="text-sm font-medium">Instructions</label>
            <Textarea value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Enter detailed instructions..." className="min-h-[300px] resize-y" />
          </div>
        </TabsContent>

        {/* Commentary */}
        <TabsContent value="commentary" className="flex-1 flex flex-col mt-4 overflow-y-auto">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-sm font-medium">Commentary Prompts</h3>
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Plus className="h-4 w-4 mr-2" />Add Prompt</Button>
              </DialogTrigger>
              <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Create Commentary Agent</DialogTitle>
                  <DialogDescription>Create a new commentary agent for analyzing regulations.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div><label className="text-sm text-muted-foreground mb-1 block">Name</label><Input value={newAgentName} onChange={e => setNewAgentName(e.target.value)} placeholder="e.g., Legal Expert" /></div>
                    <div><label className="text-sm text-muted-foreground mb-1 block">Description</label><Input value={newAgentDescription} onChange={e => setNewAgentDescription(e.target.value)} placeholder="Brief description..." /></div>
                  </div>
                  <div><label className="text-sm text-muted-foreground mb-1 block">Instructions</label><Textarea value={newAgentInstructions} onChange={e => setNewAgentInstructions(e.target.value)} placeholder="Enter instructions..." className="min-h-[300px] resize-y" /></div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateDialogOpen(false)} disabled={creatingAgent}>Cancel</Button>
                  <Button onClick={createCommentaryAgentFn} disabled={creatingAgent || !newAgentName.trim() || !newAgentInstructions.trim()}>
                    {creatingAgent ? "Creating..." : "Create Agent"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {/* Edit Dialog */}
          <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader><DialogTitle>Edit Commentary Agent</DialogTitle><DialogDescription>Update the commentary agent.</DialogDescription></DialogHeader>
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div><label className="text-sm text-muted-foreground mb-1 block">Name</label><Input value={editAgentName} onChange={e => setEditAgentName(e.target.value)} /></div>
                  <div><label className="text-sm text-muted-foreground mb-1 block">Description</label><Input value={editAgentDescription} onChange={e => setEditAgentDescription(e.target.value)} /></div>
                </div>
                <div><label className="text-sm text-muted-foreground mb-1 block">Instructions</label><Textarea value={editAgentInstructions} onChange={e => setEditAgentInstructions(e.target.value)} className="min-h-[300px] resize-y" /></div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={updatingAgent}>Cancel</Button>
                <Button onClick={async () => {
                  if (!editingAgent) return;
                  setUpdatingAgent(true);
                  setCommentaryAgents(prev => prev.map(a => a.id === editingAgent.id ? { ...a, name: editAgentName, description: editAgentDescription, instructions: editAgentInstructions } : a));
                  await updateCommentaryAgentFn(editingAgent.id);
                  setUpdatingAgent(false); setEditDialogOpen(false); setEditingAgent(null);
                }} disabled={updatingAgent || !editAgentName.trim() || !editAgentInstructions.trim()}>
                  {updatingAgent ? "Updating..." : "Update Agent"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <div className="space-y-3 flex-1">
            {loadingCommentary ? (
              <div className="text-center py-8 text-muted-foreground">Loading commentary agents...</div>
            ) : commentaryAgents.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">No commentary prompts found. Click "Add Prompt" to create one.</div>
            ) : (
              commentaryAgents.map(ca => (
                <div key={ca.id} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="font-medium text-sm">{ca.name}</h4>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => {
                        setEditingAgent(ca); setEditAgentName(ca.name);
                        setEditAgentDescription(ca.description || ""); setEditAgentInstructions(ca.instructions);
                        setEditDialogOpen(true);
                      }} className="h-8"><Edit className="h-3 w-3 mr-1" />Edit</Button>
                      <Button variant="ghost" size="sm" onClick={() => deleteCommentaryAgentFn(ca.id)} className="h-8 w-8 p-0 hover:bg-destructive/10 hover:text-destructive">
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                  <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded">
                    {ca.instructions.length > 100 ? `${ca.instructions.substring(0, 100)}...` : ca.instructions}
                  </div>
                </div>
              ))
            )}
          </div>
        </TabsContent>

        {/* Versions */}
        <TabsContent value="versions" className="flex-1 mt-4 overflow-y-auto">
          <VersionControl agentId={agent.id} currentName={agentName} currentDescription={description} currentInstructions={instructions}
            onRevert={handleVersionRevert} hasUnsavedChanges={hasChanges} />
        </TabsContent>

        {/* Chat */}
        <TabsContent value="chat" className="flex-1 flex flex-col mt-4 min-h-0">
          <div className="flex-shrink-0 mb-4">
            <Popover open={openDocumentSelect} onOpenChange={setOpenDocumentSelect}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" aria-expanded={openDocumentSelect} className="w-full justify-between">
                  <span className="truncate">{selectedDocument ? selectedDocument.title : "Select a document..."}</span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[500px] p-0">
                <Command filter={() => 1}>
                  <CommandInput placeholder="Search documents..." value={documentSearch} onValueChange={setDocumentSearch} />
                  <CommandList>
                    <CommandEmpty>{loadingDocuments ? "Loading..." : isSearching ? `No results for "${documentSearch}"` : "No documents found."}</CommandEmpty>
                    <CommandGroup>
                      {documents.map(doc => (
                        <CommandItem key={doc.id} onSelect={() => { setSelectedDocument(doc); setOpenDocumentSelect(false); }} className="py-3 px-2">
                          <div className="flex items-start space-x-2 w-full">
                            <Check className={cn("h-4 w-4 shrink-0", selectedDocument?.id === doc.id ? "opacity-100" : "opacity-0")} />
                            <div className="flex flex-col space-y-1 flex-1 min-w-0">
                              <span className="font-medium text-sm truncate">{doc.title}</span>
                              {doc.actDescription && <span className="text-xs text-blue-600 truncate">{doc.actDescription}</span>}
                              {doc.department && <span className="text-xs text-muted-foreground truncate">{doc.department}</span>}
                              {doc.description && <span className="text-xs text-muted-foreground line-clamp-2">{doc.description}</span>}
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

          <div className="flex-1 overflow-y-auto space-y-4 min-h-0">
            {messages.map(msg => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-3 max-w-[80%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                  {msg.sender === 'agent' ? (
                    <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center flex-shrink-0"><Bot className="h-5 w-5 text-primary" /></div>
                  ) : (
                    <Avatar className="h-8 w-8 flex-shrink-0"><AvatarFallback>U</AvatarFallback></Avatar>
                  )}
                  <div className={`rounded-lg p-3 max-w-full break-words ${msg.sender === 'agent' ? 'bg-secondary text-secondary-foreground' : 'bg-primary text-primary-foreground'}`}>
                    {msg.content === "typing..." ? (
                      <div className="flex items-center space-x-1">
                        <span className="text-sm italic">Typing</span>
                        <div className="flex space-x-1">
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse" />
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.2s' }} />
                          <div className="w-1 h-1 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.4s' }} />
                        </div>
                      </div>
                    ) : <div className="whitespace-pre-wrap">{msg.content}</div>}
                  </div>
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          <div className="border-t pt-3 mt-3 flex-shrink-0">
            <div className="flex gap-2">
              <Textarea placeholder="Type your message..." className="h-5 resize-none" value={message} onChange={e => setMessage(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} />
              <Button onClick={sendMessage} className="shrink-0 h-10" disabled={isLoadingMessage || !message.trim() || !selectedDocument}>
                {isLoadingMessage ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { useState, useEffect, useRef } from "react";
import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { Send, Bot, Save, Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback } from "../ui/avatar";
import { toast } from "../../hooks/use-toast";
import { useAuth } from "../../contexts/AuthContext";
import { SystemAgent } from "../../types";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Input } from "../ui/input";
import { cn } from "../../lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { versionControl } from "../../utils/versionControl";
import { api } from "../../lib/api";
import { env } from "../../lib/env";
import { researchFetch } from "../../lib/apiAuth";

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
  const [activeTab, setActiveTab] = useState("instructions");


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
      const response = await researchFetch(`${env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app"}/agents/${agent.id}`, {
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


  return (
    <div className="flex-1 flex flex-col min-h-0">
      <Tabs defaultValue="instructions" className="flex-1 flex flex-col min-h-0" onValueChange={setActiveTab}>
        <TabsList className="w-full justify-start rounded-none bg-transparent p-0 h-auto border-b border-border -mx-6 px-6 w-[calc(100%+3rem)]">
          <TabsTrigger value="instructions" className="rounded-none border-b-2 border-transparent data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground px-3 pb-2 pt-1">Instructions</TabsTrigger>
          <TabsTrigger value="chat" className="rounded-none border-b-2 border-transparent data-[state=active]:border-shakespeare-500 data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:text-foreground px-3 pb-2 pt-1">Chat</TabsTrigger>
        </TabsList>

        {/* Instructions */}
        <TabsContent value="instructions" className="flex-1 overflow-y-auto min-h-0">
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">Agent Name</label>
              <Input value={agentName} onChange={e => setAgentName(e.target.value)} placeholder="Enter agent name..." />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Description</label>
              <Textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Enter description..." className="min-h-[80px] resize-none" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Instructions</label>
              <Textarea value={instructions} onChange={e => setInstructions(e.target.value)} placeholder="Enter detailed instructions..." className="h-[400px] shrink-0 resize-y" />
            </div>
          </div>
        </TabsContent>


        {/* Chat */}
        <TabsContent value="chat" className="flex-1 overflow-hidden min-h-0">
          <div className="flex flex-col h-full">
            <div className="shrink-0 py-3 border-b">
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

            <div className="flex-1 overflow-y-auto py-4 space-y-4">
              {messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`flex gap-3 max-w-[80%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                    {msg.sender === 'agent' ? (
                      <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center shrink-0"><Bot className="h-5 w-5 text-primary" /></div>
                    ) : (
                      <Avatar className="h-8 w-8 shrink-0"><AvatarFallback>U</AvatarFallback></Avatar>
                    )}
                    <div className={`rounded-lg p-3 max-w-full break-words text-sm ${msg.sender === 'agent' ? 'bg-secondary text-secondary-foreground' : 'bg-primary text-primary-foreground'}`}>
                      {msg.content === "typing..." ? (
                        <div className="flex items-center space-x-1">
                          <span className="italic">Typing</span>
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

            <div className="shrink-0 border-t pt-3">
              <div className="flex gap-2">
                <Textarea placeholder="Type your message..." className="min-h-0 h-10 resize-none" value={message} onChange={e => setMessage(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} />
                <Button onClick={sendMessage} className="shrink-0 h-10" disabled={isLoadingMessage || !message.trim() || !selectedDocument}>
                  {isLoadingMessage ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Save bar — hidden on Chat tab */}
      {activeTab !== 'chat' && <div className="shrink-0 border-t bg-white -mx-6 px-6 py-2 flex items-center justify-between">
        {lastSavedAt && (
          <span className="text-xs text-muted-foreground">
            Last saved: {lastSavedAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at {lastSavedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
          </span>
        )}
        <div className="ml-auto">
          <Button variant={hasChanges ? "default" : "secondary"} size="sm" onClick={handleSaveChanges} disabled={!hasChanges || isSaving}
            className={cn("transition-all duration-200", !hasChanges && "opacity-60", recentlySaved && "bg-green-600 hover:bg-green-700")}>
            {isSaving ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Saving...</>
              : recentlySaved ? <><Check className="h-4 w-4 mr-1" />Saved!</>
              : hasChanges ? <><Save className="h-4 w-4 mr-1" />Save Changes</>
              : <><Save className="h-4 w-4 mr-1" />No changes</>}
          </Button>
        </div>
      </div>}
    </div>
  );
}

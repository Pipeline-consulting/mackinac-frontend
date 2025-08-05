import { useParams } from "react-router-dom";
import { useState } from "react";
import { mockAgents, mockRegulations } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Check, Send, Bot, Save, Pencil, X, Search, Plus, ChevronDown } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "../hooks/use-toast";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "../components/ui/accordion";
import { cn } from "../lib/utils";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([
    {
      id: "1",
      content: "Hello! How can I assist you with building codes today?",
      sender: "agent"
    },
    {
      id: "2",
      content: "Can you explain the requirements for emergency exits in commercial buildings?",
      sender: "user"
    }
  ]);
  
  // Find agent by id
  const agent = mockAgents.find(a => a.id === id);
  
  // State for system prompt and commentary prompts
  const [systemPrompt, setSystemPrompt] = useState(agent?.systemPrompt || "");
  const [commentaryPrompts, setCommentaryPrompts] = useState([
    { id: "1", title: "Introduction Commentary", prompt: "" },
    { id: "2", title: "Technical Review", prompt: "" }
  ]);
  const [activeCommentaryTab, setActiveCommentaryTab] = useState("1");
  
  // State for editing agent name
  const [isEditingName, setIsEditingName] = useState(false);
  const [agentName, setAgentName] = useState(agent?.name || "");
  
  // State for rule selection dropdown
  const [selectedRule, setSelectedRule] = useState("");
  const [isRuleDropdownOpen, setIsRuleDropdownOpen] = useState(false);
  const [ruleSearchQuery, setRuleSearchQuery] = useState("");
  
  if (!agent) {
    return <div className="p-6">Agent not found</div>;
  }
  
  // Filter rules based on search query
  const filteredRules = mockRegulations.filter(rule => 
    rule.title.toLowerCase().includes(ruleSearchQuery.toLowerCase()) || 
    rule.regulationId.toLowerCase().includes(ruleSearchQuery.toLowerCase())
  );
  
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
    
    // Simulate agent response (in a real app, you would call an API)
    setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          id: `agent-${Date.now()}`,
          content: "I'm analyzing the regulations regarding emergency exits in commercial buildings. According to building code standards, commercial buildings must have clearly marked exits with illuminated signage, unobstructed pathways, and doors that swing in the direction of exit travel. The number of required exits depends on occupancy load and building size.",
          sender: "agent"
        }
      ]);
    }, 1000);
  };

  const handleSavePrompt = () => {
    // In a real app, this would save to the backend
    toast({
      title: "Changes saved",
      description: "Your changes have been saved successfully."
    });
  };
  
  const handleSaveName = () => {
    // In a real app, this would save to the backend
    setIsEditingName(false);
    toast({
      title: "Agent name updated",
      description: "Your changes have been saved successfully."
    });
  };
  
  const handleCancelNameEdit = () => {
    // Reset to original value and exit edit mode
    setAgentName(agent.name);
    setIsEditingName(false);
  };

  const selectRule = (rule) => {
    setSelectedRule(rule.regulationId);
    setIsRuleDropdownOpen(false);
  };

  // Functions for managing commentary prompts
  const updateCommentaryPrompt = (id: string, prompt: string) => {
    setCommentaryPrompts(prev => 
      prev.map(item => item.id === id ? { ...item, prompt } : item)
    );
  };

  const addCommentaryPrompt = () => {
    const newId = String(Date.now());
    setCommentaryPrompts(prev => [
      ...prev,
      { id: newId, title: "New Commentary", prompt: "" }
    ]);
  };

  return (
    <div className="p-6 h-screen flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div className="flex items-center">
          {!isEditingName ? (
            <div className="flex items-center">
              <h1 className="text-2xl font-bold">AI Agent <span className="text-primary">{agentName}</span></h1>
              <Button variant="ghost" size="sm" onClick={() => setIsEditingName(true)} className="ml-2">
                <Pencil className="h-3 w-3" fill="currentColor" />
              </Button>
            </div>
          ) : (
            <div className="flex items-center w-full">
              <Input 
                value={agentName} 
                onChange={(e) => setAgentName(e.target.value)} 
                className="text-primary font-bold text-2xl h-9 flex-1" 
                autoFocus
              />
              <div className="flex ml-2">
                <Button variant="ghost" size="sm" onClick={handleSaveName} className="p-1">
                  <Check className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={handleCancelNameEdit} className="p-1">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
        
        {/* Save button moved to top-right corner */}
        <Button variant="default" size="sm" onClick={handleSavePrompt}>
          <Save className="h-3 w-3 mr-1" />
          Save
        </Button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 overflow-hidden">
        <div className="border rounded-lg bg-card flex flex-col">
          <Tabs defaultValue="system" className="w-full h-full flex flex-col">
            <div className="border-b">
              <TabsList className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
                <TabsTrigger 
                  value="system" 
                  className="px-2 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-white data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  System Prompt
                </TabsTrigger>
                <TabsTrigger 
                  value="commentary" 
                  className="px-2 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-white data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  Commentary Prompt
                </TabsTrigger>
              </TabsList>
            </div>
            
            <TabsContent value="system" className="flex-1 flex flex-col overflow-hidden m-0">
              <Textarea 
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="flex-1 overflow-auto p-4 resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent"
                placeholder="Enter system prompt for the AI agent..."
              />
              <div className="border-t px-4 pt-4 pb-0 mt-auto">
                <Button onClick={handleSavePrompt} className="w-full">
                  <Save className="h-4 w-4 mr-2" />
                  Save System Prompt
                </Button>
              </div>
            </TabsContent>
            
            <TabsContent value="commentary" className="flex-1 flex flex-col overflow-hidden m-0">
              <div className="flex-1 overflow-auto p-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium">Commentary Prompts</h3>
                  <Button onClick={addCommentaryPrompt} size="sm" variant="outline">
                    <Plus className="h-4 w-4 mr-2" />
                    Add Prompt
                  </Button>
                </div>
                
                <Accordion type="single" collapsible value={activeCommentaryTab} onValueChange={setActiveCommentaryTab} className="w-full">
                  {commentaryPrompts.map((item) => (
                    <AccordionItem key={item.id} value={item.id} className="border border-gray-200 rounded-lg mb-3">
                      <AccordionTrigger className="px-4 py-3 hover:no-underline">
                        <div className="flex items-center justify-between w-full">
                          <span className="font-medium text-left">{item.title}</span>
                          <ChevronDown className="h-4 w-4 shrink-0 transition-transform duration-200" />
                        </div>
                      </AccordionTrigger>
                      <AccordionContent className="px-4 pb-4">
                        <div className="space-y-3">
                          <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Title</label>
                            <Input 
                              value={item.title}
                              onChange={(e) => {
                                setCommentaryPrompts(prev => 
                                  prev.map(p => p.id === item.id ? { ...p, title: e.target.value } : p)
                                );
                              }}
                              placeholder="Enter title..."
                              className="w-full"
                            />
                          </div>
                          <div>
                            <label className="text-sm font-medium text-gray-700 mb-1 block">Prompt</label>
                            <Textarea 
                              value={item.prompt}
                              onChange={(e) => updateCommentaryPrompt(item.id, e.target.value)}
                              placeholder="Enter commentary prompt..."
                              className="min-h-[120px] w-full resize-none"
                            />
                          </div>
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>
            </TabsContent>
          </Tabs>
        </div>
        
        <div className="border rounded-lg bg-card flex flex-col">
          <div className="border-b p-4">
            <Popover open={isRuleDropdownOpen} onOpenChange={setIsRuleDropdownOpen}>
              <PopoverTrigger asChild>
                <Button 
                  variant="outline" 
                  role="combobox" 
                  aria-expanded={isRuleDropdownOpen}
                  className="w-full justify-between"
                >
                  <span className="truncate">
                    {selectedRule ? 
                      mockRegulations.find(rule => rule.regulationId === selectedRule)?.title || "Select a Rule..." : 
                      "Select a Rule..."
                    }
                  </span>
                  <Search className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[400px] p-0">
                <Command>
                  <CommandInput 
                    placeholder="Search rules..." 
                    value={ruleSearchQuery}
                    onValueChange={setRuleSearchQuery}
                  />
                  <CommandList>
                    <CommandEmpty>No rules found.</CommandEmpty>
                    <CommandGroup>
                      {filteredRules.map((rule) => (
                        <CommandItem
                          key={rule.id}
                          onSelect={() => selectRule(rule)}
                          className="py-3"
                        >
                          <div className="flex flex-col space-y-1 w-full">
                            <div className="flex items-center">
                              <span className="text-xs text-muted-foreground">{rule.regulationId}</span>
                            </div>
                            <span className="font-medium truncate">{rule.title}</span>
                            <span className="text-xs text-muted-foreground">{rule.department}</span>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          
          <div className="flex-1 overflow-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-3 max-w-[80%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                  {msg.sender === 'agent' ? (
                    <div className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center">
                      <Bot className="h-5 w-5 text-primary" />
                    </div>
                  ) : (
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="flex items-center justify-center">
                        U
                      </AvatarFallback>
                    </Avatar>
                  )}
                  
                  <div className={`rounded-lg p-3 ${
                    msg.sender === 'agent' 
                      ? 'bg-secondary text-secondary-foreground' 
                      : 'bg-primary text-primary-foreground'
                  }`}>
                    {msg.content}
                  </div>
                </div>
              </div>
            ))}
          </div>
          
          <div className="border-t p-3">
            <div className="flex gap-2">
              <Textarea 
                placeholder="Type your message..." 
                className="min-h-[50px]"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
              />
              <Button onClick={sendMessage} className="shrink-0">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

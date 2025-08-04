import { useParams } from "react-router-dom";
import { useState, useEffect } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Check, Send, Bot, Save, Pencil, X, Search } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "../hooks/use-toast";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { cn } from "../lib/utils";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "../components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
import { UserAgent } from "../types";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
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
  
  // State for agent data
  const [agent, setAgent] = useState<UserAgent | null>(null);
  const [loading, setLoading] = useState(true);
  
  // State for system prompt and training data
  const [systemPrompt, setSystemPrompt] = useState("");
  const [trainingData, setTrainingData] = useState("# Commercial Building Safety\n\n- All exits must be clearly marked\n- Emergency lighting required\n- Minimum exit width: 32 inches\n- Maximum travel distance to exit: 200 feet");
  
  // State for editing agent name
  const [isEditingName, setIsEditingName] = useState(false);
  const [agentName, setAgentName] = useState("");
  
  // State for rule selection dropdown
  const [selectedRule, setSelectedRule] = useState("");
  const [isRuleDropdownOpen, setIsRuleDropdownOpen] = useState(false);
  const [ruleSearchQuery, setRuleSearchQuery] = useState("");
  
  // State for real regulations data
  const [regulations, setRegulations] = useState<any[]>([]);
  const [loadingRegulations, setLoadingRegulations] = useState(true);

  // Fetch agent data
  useEffect(() => {
    const fetchAgent = async () => {
      if (!id || !user?.id) return;
      
      try {
        const { data, error } = await supabase
          .from('user_agents')
          .select('*')
          .eq('id', id)
          .eq('user_id', user.id)
          .single();

        if (error) {
          console.error('Error fetching agent:', error);
          toast({
            title: "Error",
            description: "Failed to load agent details.",
            variant: "destructive",
          });
        } else if (data) {
          setAgent(data);
          setSystemPrompt(data.system_prompt || "");
          setAgentName(data.name || "");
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
  }, [id, user?.id]);

  // Fetch regulations data
  useEffect(() => {
    const fetchRegulations = async () => {
      try {
        setLoadingRegulations(true);
        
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
        
        // Then fetch documents from each source
        const allRegulations: any[] = [];

        for (const source of sourcesData.sources) {
          try {
            const documentsResponse = await fetch(
              `https://mackinac-research-api-production.up.railway.app/sources/${source.id}/documents?page=1&page_size=20`,
              {
                headers: {
                  'accept': 'application/json'
                }
              }
            );

            if (documentsResponse.ok) {
              const documentsData = await documentsResponse.json();
              
              // Ensure we have valid documents array
              if (documentsData && documentsData.documents && Array.isArray(documentsData.documents)) {
                // Transform each document to match our Regulation interface
                const sourceRegulations = documentsData.documents.map((doc: any) => {
                  // Access the nested content object
                  const content = doc.content || {};
                  
                  // Safely extract and clean description from content.content
                  let description = 'Regulatory content';
                  if (typeof content.content === 'string') {
                    // Clean up the content and truncate
                    const cleanContent = content.content.replace(/\s+/g, ' ').trim();
                    description = cleanContent.length > 200 ? cleanContent.substring(0, 200) + '...' : cleanContent;
                  }

                  // Create a better title
                  let title = 'Untitled Regulation';
                  if (content.title && content.title !== 'undefined') {
                    title = content.title;
                  } else if (content.section_number) {
                    title = `Section ${content.section_number}`;
                  } else if (content.chapter) {
                    title = `Chapter ${content.chapter}`;
                  }

                  // Better department/classification handling
                  let department = source.name;
                  if (content.bureau && content.bureau !== 'undefined') {
                    department = content.bureau;
                  } else if (content.classification && content.classification !== 'undefined') {
                    department = content.classification.charAt(0).toUpperCase() + content.classification.slice(1);
                  }

                  // Better division/chapter handling using act_info
                  let division = 'Regulatory Affairs';
                  if (content.act_info?.act_description) {
                    division = content.act_info.act_description;
                  } else if (content.chapter) {
                    division = `Chapter ${content.chapter}`;
                  }

                  // Format filed date better
                  let filed = 'N/A';
                  if (content.scraped_at) {
                    try {
                      const date = new Date(content.scraped_at);
                      filed = date.toLocaleDateString();
                    } catch {
                      filed = content.scraped_at;
                    }
                  }

                  return {
                    id: content._id || doc.id || Math.random().toString(),
                    title: title,
                    description: description,
                    regulationId: content.section_number || content._id || doc.id,
                    department: department,
                    division: division,
                    filed: filed,
                    effective: content.is_active ? 'Active' : 'N/A',
                    status: content.is_repealed ? 'Under Review' as const : 'Active' as const,
                    url: content.source_url || source.url,
                    sourceId: source.id,
                    sourceName: source.name
                  };
                });

                allRegulations.push(...sourceRegulations);
              }
            }
          } catch (docError) {
            console.error(`Error fetching documents for source ${source.id}:`, docError);
            // Continue with other sources even if one fails
          }
        }

        setRegulations(allRegulations);
        
      } catch (error) {
        console.error('Error fetching regulations:', error);
        toast({
          title: "Error",
          description: "Failed to load regulations.",
          variant: "destructive",
        });
      } finally {
        setLoadingRegulations(false);
      }
    };

    fetchRegulations();
  }, []);

  if (loading) {
    return (
      <div className="p-6 flex justify-center items-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        <span className="ml-3 text-muted-foreground">Loading agent...</span>
      </div>
    );
  }

  if (!agent) {
    return <div className="p-6">Agent not found</div>;
  }
  
  // Filter rules based on search query
  const filteredRules = regulations.filter(rule => 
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

  const handleSavePrompt = async () => {
    if (!agent || !user?.id) return;
    
    try {
      const { error } = await supabase
        .from('user_agents')
        .update({ system_prompt: systemPrompt })
        .eq('id', agent.id)
        .eq('user_id', user.id);

      if (error) {
        console.error('Error saving prompt:', error);
        toast({
          title: "Error",
          description: "Failed to save system prompt.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Success",
          description: "System prompt saved successfully."
        });
      }
    } catch (error) {
      console.error('Error saving prompt:', error);
      toast({
        title: "Error",
        description: "Failed to save system prompt.",
        variant: "destructive",
      });
    }
  };
  
  const handleSaveName = async () => {
    if (!agent || !user?.id) return;
    
    try {
      const { error } = await supabase
        .from('user_agents')
        .update({ name: agentName })
        .eq('id', agent.id)
        .eq('user_id', user.id);

      if (error) {
        console.error('Error saving name:', error);
        toast({
          title: "Error",
          description: "Failed to save agent name.",
          variant: "destructive",
        });
      } else {
        setIsEditingName(false);
        toast({
          title: "Success",
          description: "Agent name updated successfully."
        });
      }
    } catch (error) {
      console.error('Error saving name:', error);
      toast({
        title: "Error",
        description: "Failed to save agent name.",
        variant: "destructive",
      });
    }
  };
  
  const handleCancelNameEdit = () => {
    // Reset to original value and exit edit mode
    setAgentName(agent?.name || "");
    setIsEditingName(false);
  };

  const selectRule = (rule) => {
    setSelectedRule(rule.regulationId);
    setIsRuleDropdownOpen(false);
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
                  value="training" 
                  className="px-2 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-white data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  History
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
            
            <TabsContent value="training" className="flex-1 flex overflow-hidden m-0 p-4">
              <Textarea 
                value={trainingData}
                onChange={(e) => setTrainingData(e.target.value)}
                className="w-full min-h-full resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 p-0 bg-transparent"
                placeholder="Enter training data for the AI agent..."
              />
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
                      regulations.find(rule => rule.regulationId === selectedRule)?.title || "Select a Rule..." : 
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

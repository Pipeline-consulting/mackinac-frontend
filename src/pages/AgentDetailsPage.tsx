import { useParams, useNavigate } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Check, Send, Bot, Save, Pencil, X, Trash2 } from "lucide-react";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { toast } from "../hooks/use-toast";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { useAuth } from "../contexts/AuthContext";
import { SystemAgent } from "../types";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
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
  
  // State for agent data
  const [agent, setAgent] = useState<SystemAgent | null>(null);
  const [loading, setLoading] = useState(true);
  const isSystemAdmin = user?.email === 'system_admin@mackinac.org' || user?.role === 'system_admin';
  
  // State for agent instructions and training data
  const [instructions, setInstructions] = useState("");
  const [trainingData, setTrainingData] = useState("# Commercial Building Safety\n\n- All exits must be clearly marked\n- Emergency lighting required\n- Minimum exit width: 32 inches\n- Maximum travel distance to exit: 200 feet");
  
  // State for editing agent name
  const [isEditingName, setIsEditingName] = useState(false);
  const [agentName, setAgentName] = useState("");
  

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
            
            // Add initial greeting message
            setMessages([{
              id: `agent-greeting-${Date.now()}`,
              content: `Hello! I'm ${foundAgent.name}. ${foundAgent.description} How can I assist you today?`,
              sender: "agent"
            }]);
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
  
  
  const sendMessage = async () => {
    if (!message.trim() || !agent || !user?.id || isLoadingMessage) return;
    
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
      const response = await fetch('https://mackinac-research-api-production.up.railway.app/agent-chat', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          user_id: user.id,
          query: userMessage.content,
          agent_id: agent.id,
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

  const handleSaveInstructions = async () => {
    if (!isSystemAdmin) {
      toast({
        title: "Unauthorized",
        description: "Only system administrators can modify agents.",
        variant: "destructive",
      });
      return;
    }
    
    if (!agent) return;
    
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/agents/${agent.id}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          instructions: instructions
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update agent');
      }

      toast({
        title: "Success",
        description: "Agent instructions saved successfully."
      });
    } catch (error) {
      console.error('Error saving instructions:', error);
      toast({
        title: "Error",
        description: "Failed to save agent instructions.",
        variant: "destructive",
      });
    }
  };
  
  const handleSaveName = async () => {
    if (!isSystemAdmin) {
      toast({
        title: "Unauthorized",
        description: "Only system administrators can modify agents.",
        variant: "destructive",
      });
      return;
    }
    
    if (!agent) return;
    
    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/agents/${agent.id}`, {
        method: 'PUT',
        headers: {
          'accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: agentName
        })
      });

      if (!response.ok) {
        throw new Error('Failed to update agent');
      }

      setIsEditingName(false);
      toast({
        title: "Success",
        description: "Agent name updated successfully."
      });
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


  const handleDeleteAgent = async () => {
    if (!isSystemAdmin) {
      toast({
        title: "Unauthorized",
        description: "Only system administrators can delete agents.",
        variant: "destructive",
      });
      return;
    }

    if (!agent || !window.confirm("Are you sure you want to delete this agent?")) return;

    try {
      const response = await fetch(`https://mackinac-research-api-production.up.railway.app/agents/${agent.id}`, {
        method: 'DELETE',
        headers: {
          'accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to delete agent');
      }

      toast({
        title: "Success",
        description: "Agent deleted successfully."
      });
      navigate('/agents');
    } catch (error) {
      console.error('Error deleting agent:', error);
      toast({
        title: "Error",
        description: "Failed to delete agent.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="p-6 h-screen flex flex-col max-h-screen">
      <div className="flex justify-between items-center mb-6 flex-shrink-0">
        <div className="flex items-center gap-3">
          {!isEditingName ? (
            <div className="flex items-center">
              <h1 className="text-2xl font-bold">AI Agent <span className="text-primary">{agentName}</span></h1>
              {isSystemAdmin && (
                <Button variant="ghost" size="sm" onClick={() => setIsEditingName(true)} className="ml-2">
                  <Pencil className="h-3 w-3" fill="currentColor" />
                </Button>
              )}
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
        
        {/* Action buttons for system admin */}
        {isSystemAdmin && (
          <div className="flex gap-2">
            <Button variant="default" size="sm" onClick={handleSaveInstructions}>
              <Save className="h-3 w-3 mr-1" />
              Save
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDeleteAgent}>
              <Trash2 className="h-3 w-3 mr-1" />
              Delete
            </Button>
          </div>
        )}
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 min-h-0">
        <div className="border rounded-lg bg-card flex flex-col min-h-0">
          <Tabs defaultValue="system" className="w-full h-full flex flex-col min-h-0">
            <div className="border-b flex-shrink-0">
              <TabsList className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
                <TabsTrigger 
                  value="system" 
                  className="px-2 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-white data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  Instructions
                </TabsTrigger>
                <TabsTrigger 
                  value="training" 
                  className="px-2 data-[state=active]:shadow-none relative h-12 data-[state=active]:bg-white data-[state=active]:border-b-2 data-[state=active]:border-primary rounded-none"
                >
                  History
                </TabsTrigger>
              </TabsList>
            </div>
            
            <TabsContent value="system" className="flex-1 flex flex-col min-h-0 m-0">
              <Textarea 
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="flex-1 min-h-0 p-4 resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 bg-transparent"
                placeholder="Enter instructions for the AI agent..."
                readOnly={!isSystemAdmin}
              />
              {isSystemAdmin && (
                <div className="border-t px-4 pt-4 pb-4 flex-shrink-0">
                  <Button onClick={handleSaveInstructions} className="w-full">
                    <Save className="h-4 w-4 mr-2" />
                    Save Instructions
                  </Button>
                </div>
              )}
            </TabsContent>
            
            <TabsContent value="training" className="flex-1 min-h-0 m-0 p-4">
              <Textarea 
                value={trainingData}
                onChange={(e) => setTrainingData(e.target.value)}
                className="w-full h-full resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 p-0 bg-transparent"
                placeholder="Enter training data for the AI agent..."
              />
            </TabsContent>
          </Tabs>
        </div>
        
        <div className="border rounded-lg bg-card flex flex-col min-h-0">
          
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
      </div>
    </div>
  );
}

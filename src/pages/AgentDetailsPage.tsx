import { useParams } from "react-router-dom";
import { useState } from "react";
import { mockAgents } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Check, Send, Bot, Save, Pencil, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "../hooks/use-toast";
import { Input } from "../components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { cn } from "../lib/utils";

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
  
  // State for system prompt and training data
  const [systemPrompt, setSystemPrompt] = useState(agent?.systemPrompt || "");
  const [trainingData, setTrainingData] = useState("# Commercial Building Safety\n\n- All exits must be clearly marked\n- Emergency lighting required\n- Minimum exit width: 32 inches\n- Maximum travel distance to exit: 200 feet");
  
  // State for editing agent name
  const [isEditingName, setIsEditingName] = useState(false);
  const [agentName, setAgentName] = useState(agent?.name || "");
  
  if (!agent) {
    return <div className="p-6">Agent not found</div>;
  }
  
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
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 flex-1 overflow-hidden">
        <div className="border rounded-lg bg-card flex flex-col">
          <Tabs defaultValue="system" className="w-full">
            <div className="border-b">
              <TabsList className="flex w-full justify-start space-x-8 px-4 h-12 bg-transparent">
                <TabsTrigger 
                  value="system" 
                  className={cn(
                    "px-2 data-[state=active]:shadow-none relative h-12",
                    "after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0",
                    "after:h-[1px] after:bg-border",
                    "data-[state=active]:after:h-[2px] data-[state=active]:after:bg-primary"
                  )}
                >
                  System Prompt
                </TabsTrigger>
                <TabsTrigger 
                  value="training" 
                  className={cn(
                    "px-2 data-[state=active]:shadow-none relative h-12",
                    "after:content-[''] after:absolute after:bottom-0 after:left-0 after:right-0",
                    "after:h-[1px] after:bg-border",
                    "data-[state=active]:after:h-[2px] data-[state=active]:after:bg-primary"
                  )}
                >
                  Training
                </TabsTrigger>
              </TabsList>
            </div>
            
            <TabsContent value="system" className="p-4">
              <div className="flex justify-end mb-2">
                <Button variant="outline" size="sm" onClick={handleSavePrompt}>
                  <Save className="h-3 w-3 mr-1" />
                  Save
                </Button>
              </div>
              <Textarea 
                value={systemPrompt}
                onChange={(e) => setSystemPrompt(e.target.value)}
                className="min-h-[200px] w-full p-3 text-sm flex-1"
                placeholder="Enter system prompt for the AI agent..."
              />
            </TabsContent>
            
            <TabsContent value="training" className="p-4">
              <div className="flex justify-end mb-2">
                <Button variant="outline" size="sm" onClick={handleSavePrompt}>
                  <Save className="h-3 w-3 mr-1" />
                  Save
                </Button>
              </div>
              <Textarea 
                value={trainingData}
                onChange={(e) => setTrainingData(e.target.value)}
                className="min-h-[200px] w-full p-3 text-sm flex-1"
                placeholder="Enter training data for the AI agent..."
              />
            </TabsContent>
          </Tabs>
        </div>
        
        <div className="border rounded-lg bg-card flex flex-col">
          <div className="border-b p-4">
            <Select>
              <SelectTrigger>
                <SelectValue placeholder="Select a Rule..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="building-code">Building Code Requirements</SelectItem>
                <SelectItem value="fire-safety">Fire Safety Regulations</SelectItem>
                <SelectItem value="accessibility">Accessibility Standards</SelectItem>
                <SelectItem value="energy-code">Energy Code Compliance</SelectItem>
              </SelectContent>
            </Select>
          </div>
          
          <div className="flex-1 overflow-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`flex gap-3 max-w-[80%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                  <Avatar className="h-8 w-8">
                    {msg.sender === 'agent' ? (
                      <Bot className="h-5 w-5 text-primary" />
                    ) : null}
                    <AvatarFallback>
                      {msg.sender === 'agent' ? 'AI' : 'U'}
                    </AvatarFallback>
                  </Avatar>
                  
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

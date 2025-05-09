import { useParams } from "react-router-dom";
import { useState } from "react";
import { mockAgents } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Check, Pencil, Send, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";
import { toast } from "../hooks/use-toast";
import { Input } from "../components/ui/input";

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
  
  // State for editing system prompt
  const [isEditing, setIsEditing] = useState(false);
  const [systemPrompt, setSystemPrompt] = useState(agent?.systemPrompt || "");
  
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
    setIsEditing(false);
    toast({
      title: "System prompt updated",
      description: "Your changes have been saved successfully."
    });
  };

  const handleCancelEdit = () => {
    // Reset to original value and exit edit mode
    setSystemPrompt(agent.systemPrompt);
    setIsEditing(false);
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
        <div className="border rounded-lg bg-card p-5 flex flex-col">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">System Prompt</h2>
            {!isEditing ? (
              <Button variant="outline" size="sm" onClick={() => setIsEditing(true)}>
                <Pencil className="h-3 w-3 mr-1" />
                Edit
              </Button>
            ) : (
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={handleCancelEdit}>
                  <X className="h-3 w-3 mr-1" />
                  Cancel
                </Button>
                <Button size="sm" onClick={handleSavePrompt}>
                  <Save className="h-3 w-3 mr-1" />
                  Save
                </Button>
              </div>
            )}
          </div>
          
          {isEditing ? (
            <Textarea 
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="min-h-[200px] w-full p-3 text-sm flex-1"
              placeholder="Enter system prompt for the AI agent..."
            />
          ) : (
            <div className="bg-muted/30 rounded-md p-4 text-sm flex-1 overflow-y-auto">
              <p>{systemPrompt}</p>
            </div>
          )}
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
                      <AvatarImage src="/lovable-uploads/67e2eaad-aeb7-49a1-b447-754cab136a19.png" />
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


import { useParams } from "react-router-dom";
import { useState } from "react";
import { mockAgents } from "../data/mockData";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Pencil, Send } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "../components/ui/avatar";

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

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">AI Agent <span className="text-primary">{agent.name}</span></h1>
        <Button>
          <Pencil className="h-4 w-4 mr-2" />
          Save Changes
        </Button>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="border rounded-lg bg-card p-5">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-medium">System Prompt</h2>
            <Button variant="outline" size="sm">
              <Pencil className="h-3 w-3 mr-1" />
              Edit
            </Button>
          </div>
          
          <div className="bg-muted/30 rounded-md p-4 text-sm">
            <p>{agent.systemPrompt}</p>
          </div>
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

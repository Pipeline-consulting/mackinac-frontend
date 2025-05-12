
import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { ChatInput } from "../components/ChatInput";
import { ChatMessage } from "../components/ChatMessage";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { ChatMessage as ChatMessageType } from "../types";
import { MessageSquare, Info, History, Settings, BookOpen } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";

export default function AgentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("split-view");
  
  // Mock agent data - in a real implementation this would come from an API
  const agent = {
    id: id || "1",
    name: "Regulatory Analysis Agent",
    description: "AI assistant specialized in analyzing regulatory documents and answering questions about Michigan regulations.",
    status: "Active",
    systemPrompt: "You are a regulatory analysis assistant for the Mackinac Center. Your job is to analyze regulatory documents and provide insights on Michigan state regulations."
  };
  
  useEffect(() => {
    // Add a welcome message when the chat first loads
    setMessages([
      {
        id: "welcome",
        content: `Hello! I'm ${agent.name}. How can I assist you with Michigan regulations today?`,
        sender: "agent",
        timestamp: new Date().toISOString()
      }
    ]);
  }, [agent.name]);

  const handleSendMessage = (content: string) => {
    // Add user message
    const userMessage: ChatMessageType = {
      id: `user-${Date.now()}`,
      content,
      sender: "user",
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, userMessage]);
    
    // Simulate AI response
    setIsLoading(true);
    
    setTimeout(() => {
      const aiMessage: ChatMessageType = {
        id: `agent-${Date.now()}`,
        content: `I've analyzed your query about "${content.substring(0, 30)}..." and found relevant regulations. Based on Michigan's regulatory framework, this would fall under [Department] jurisdiction. Let me provide more details...`,
        sender: "agent",
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, aiMessage]);
      setIsLoading(false);
    }, 1500);
  };
  
  return (
    <div className="p-6 h-[calc(100vh-56px)] flex flex-col">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">{agent.name}</h1>
          <p className="text-muted-foreground">{agent.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex h-2 w-2 rounded-full ${agent.status === "Active" ? "bg-green-500" : "bg-yellow-500"}`}></span>
          <span>{agent.status}</span>
        </div>
      </div>
      
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col">
        <TabsList className="mb-4">
          <TabsTrigger value="split-view" className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Split View
          </TabsTrigger>
          <TabsTrigger value="chat" className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4" />
            Chat
          </TabsTrigger>
          <TabsTrigger value="info" className="flex items-center gap-2">
            <Info className="h-4 w-4" />
            Info
          </TabsTrigger>
          <TabsTrigger value="history" className="flex items-center gap-2">
            <History className="h-4 w-4" />
            History
          </TabsTrigger>
          <TabsTrigger value="sources" className="flex items-center gap-2">
            <BookOpen className="h-4 w-4" />
            Sources
          </TabsTrigger>
          <TabsTrigger value="settings" className="flex items-center gap-2">
            <Settings className="h-4 w-4" />
            Settings
          </TabsTrigger>
        </TabsList>
        
        {/* New Split View Tab Content */}
        <TabsContent value="split-view" className="flex-1 flex flex-row gap-4 mt-0">
          {/* Chat Section on the left */}
          <div className="flex-1 flex flex-col">
            <div className="flex-1 overflow-y-auto border rounded-md">
              <div className="divide-y">
                {messages.map(message => (
                  <ChatMessage key={message.id} message={message} />
                ))}
                {isLoading && (
                  <div className="p-4 flex items-center gap-2">
                    <div className="animate-pulse h-8 w-8 rounded-full bg-primary/20"></div>
                    <div className="animate-pulse h-4 w-32 rounded-md bg-primary/20"></div>
                  </div>
                )}
              </div>
            </div>
            
            <ChatInput onSendMessage={handleSendMessage} isLoading={isLoading} placeholder="Ask about Michigan regulations..." />
          </div>
          
          {/* System Prompt / Info on the right */}
          <div className="w-1/3 border rounded-md p-4 overflow-y-auto">
            <h2 className="text-lg font-medium mb-4">Agent Information</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">System Prompt</h3>
                <Textarea 
                  readOnly 
                  value={agent.systemPrompt} 
                  className="mt-1 bg-muted/50" 
                />
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Capabilities</h3>
                <ul className="mt-1 text-sm space-y-1">
                  <li>• Analyzing regulatory documents</li>
                  <li>• Answering questions about Michigan regulations</li>
                  <li>• Tracking regulatory changes</li>
                  <li>• Providing summaries of complex regulations</li>
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Last Updated</h3>
                <p className="mt-1 text-sm">May 9, 2025</p>
              </div>
            </div>
          </div>
        </TabsContent>
        
        <TabsContent value="chat" className="flex-1 flex flex-col space-y-4 mt-0">
          <div className="flex-1 overflow-y-auto border rounded-md">
            <div className="divide-y">
              {messages.map(message => (
                <ChatMessage key={message.id} message={message} />
              ))}
              {isLoading && (
                <div className="p-4 flex items-center gap-2">
                  <div className="animate-pulse h-8 w-8 rounded-full bg-primary/20"></div>
                  <div className="animate-pulse h-4 w-32 rounded-md bg-primary/20"></div>
                </div>
              )}
            </div>
          </div>
          
          <ChatInput onSendMessage={handleSendMessage} isLoading={isLoading} placeholder="Ask about Michigan regulations..." />
        </TabsContent>
        
        <TabsContent value="info" className="mt-0">
          <div className="border rounded-md p-4">
            <h2 className="text-lg font-medium mb-4">Agent Information</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">System Prompt</h3>
                <Textarea 
                  readOnly 
                  value={agent.systemPrompt} 
                  className="mt-1 bg-muted/50" 
                />
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Capabilities</h3>
                <ul className="mt-1 text-sm space-y-1">
                  <li>• Analyzing regulatory documents</li>
                  <li>• Answering questions about Michigan regulations</li>
                  <li>• Tracking regulatory changes</li>
                  <li>• Providing summaries of complex regulations</li>
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-medium text-muted-foreground">Last Updated</h3>
                <p className="mt-1 text-sm">May 9, 2025</p>
              </div>
            </div>
          </div>
        </TabsContent>
        
        <TabsContent value="history" className="mt-0">
          <div className="border rounded-md p-4">
            <h2 className="text-lg font-medium mb-4">Chat History</h2>
            <p className="text-muted-foreground">No previous conversations found.</p>
          </div>
        </TabsContent>
        
        <TabsContent value="sources" className="mt-0">
          <div className="border rounded-md p-4">
            <h2 className="text-lg font-medium mb-4">Connected Sources</h2>
            <div className="space-y-2">
              <div className="p-3 border rounded-md flex justify-between">
                <div>
                  <h3 className="font-medium">Michigan Regulatory Registry</h3>
                  <p className="text-sm text-muted-foreground">Last synced: Today at 10:25 AM</p>
                </div>
                <Button variant="outline" size="sm">Reconnect</Button>
              </div>
              <div className="p-3 border rounded-md flex justify-between">
                <div>
                  <h3 className="font-medium">LARA Database</h3>
                  <p className="text-sm text-muted-foreground">Last synced: Today at 09:15 AM</p>
                </div>
                <Button variant="outline" size="sm">Reconnect</Button>
              </div>
            </div>
            <Button className="w-full mt-4">Add Source</Button>
          </div>
        </TabsContent>
        
        <TabsContent value="settings" className="mt-0">
          <div className="border rounded-md p-4">
            <h2 className="text-lg font-medium mb-4">Agent Settings</h2>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Agent Name</label>
                <Input value={agent.name} className="mt-1" />
              </div>
              <div>
                <label className="text-sm font-medium">Description</label>
                <Textarea value={agent.description} className="mt-1" />
              </div>
              <div>
                <label className="text-sm font-medium">System Prompt</label>
                <Textarea value={agent.systemPrompt} className="mt-1" />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline">Cancel</Button>
                <Button>Save Changes</Button>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className="flex h-10 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
      {...props}
    />
  );
}

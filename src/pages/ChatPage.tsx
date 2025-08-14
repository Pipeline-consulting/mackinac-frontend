
import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Send, Bot, User, Loader2 } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import type { APISource } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
  id: string;
  content: string;
  sender: "user" | "ai";
  timestamp: Date;
}

export default function ChatPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      content: "Hello! I'm your AI assistant. Please select a source and ask me anything about Michigan regulations.",
      sender: "ai",
      timestamp: new Date()
    }
  ]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load sources on component mount
  useEffect(() => {
    const loadSources = async () => {
      try {
        const sourcesData = await api.getSources();
        setSources(sourcesData);
        // Set first source as default
        if (sourcesData.length > 0) {
          setSelectedSourceId(sourcesData[0].id);
        }
      } catch (error) {
        console.error('Failed to load sources:', error);
      } finally {
        setIsLoadingSources(false);
      }
    };

    loadSources();
  }, []);

  // Generate new conversation ID when source changes
  useEffect(() => {
    if (selectedSourceId) {
      setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
    }
  }, [selectedSourceId]);

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim() || !selectedSourceId || !user || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      content: input,
      sender: "user",
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    // Add thinking indicator after a brief moment
    setTimeout(() => {
      setMessages(prev => [...prev, {
        id: `thinking-${Date.now()}`,
        content: "Thinking...",
        sender: "ai",
        timestamp: new Date(),
      }]);
    }, 100);

    try {
      const response = await api.sendChatMessage({
        user_id: user.id,
        query: input,
        conversation_id: conversationId,
        source_id: selectedSourceId,
      });

      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: response.response,
        sender: "ai",
        timestamp: new Date()
      };

      setMessages(prev => {
        const withoutThinking = prev.filter(msg => !msg.content.toLowerCase().includes("thinking"));
        return [...withoutThinking, aiMessage];
      });
    } catch (error) {
      console.error('Failed to send message:', error);
      
      const errorMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: "Sorry, I encountered an error while processing your message. Please try again.",
        sender: "ai",
        timestamp: new Date()
      };

      setMessages(prev => {
        const withoutThinking = prev.filter(msg => !msg.content.toLowerCase().includes("thinking"));
        return [...withoutThinking, errorMessage];
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      <div className="border-b p-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Chat with AI</h1>
        <div className="w-[340px]">
          <Select value={selectedSourceId} onValueChange={setSelectedSourceId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={isLoadingSources ? "Loading sources..." : "Select a source"} />
            </SelectTrigger>
            <SelectContent>
              {sources.map((source) => (
                <SelectItem 
                  key={source.id} 
                  value={source.id}
                  className="data-[highlighted]:bg-gray-100 dark:data-[highlighted]:bg-gray-800"
                >
                  {source.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((message) => (
          <div
            key={message.id}
            className={`flex gap-3 ${
              message.sender === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {message.sender === "ai" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>
            )}
            <Card className={`max-w-md p-3 ${
              message.sender === "user" 
                ? "bg-primary text-primary-foreground" 
                : "bg-muted"
            }`}>
              {message.sender === "ai" ? (
                <div className="text-sm prose prose-sm max-w-none dark:prose-invert">
                  {message.content.toLowerCase().includes("thinking") ? (
                    <div className="flex items-center space-x-2">
                      <span className="text-sm">Thinking</span>
                      <div className="flex space-x-1">
                        <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse"></div>
                        <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.3s' }}></div>
                        <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{ animationDelay: '0.6s' }}></div>
                      </div>
                    </div>
                  ) : (
                    <ReactMarkdown 
                      remarkPlugins={[remarkGfm]}
                    components={{
                      // Customize code blocks
                      code: ({ node, className, children, ...props }: any) => {
                        const match = /language-(\w+)/.exec(className || '');
                        const isInline = !match;
                        return !isInline ? (
                          <pre className="bg-muted p-2 rounded-md overflow-x-auto">
                            <code className={className} {...props}>
                              {children}
                            </code>
                          </pre>
                        ) : (
                          <code className="bg-muted px-1 py-0.5 rounded text-xs" {...props}>
                            {children}
                          </code>
                        );
                      },
                      // Customize links
                      a: ({ children, href, ...props }) => (
                        <a 
                          href={href} 
                          target="_blank" 
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 underline"
                          {...props}
                        >
                          {children}
                        </a>
                      ),
                      // Customize blockquotes
                      blockquote: ({ children, ...props }) => (
                        <blockquote 
                          className="border-l-4 border-primary pl-4 italic text-muted-foreground"
                          {...props}
                        >
                          {children}
                        </blockquote>
                      ),
                      // Customize lists
                      ul: ({ children, ...props }) => (
                        <ul className="list-disc list-inside space-y-1" {...props}>
                          {children}
                        </ul>
                      ),
                      ol: ({ children, ...props }) => (
                        <ol className="list-decimal list-inside space-y-1" {...props}>
                          {children}
                        </ol>
                      ),
                      // Customize headings
                      h1: ({ children, ...props }) => (
                        <h1 className="text-lg font-bold mb-2" {...props}>
                          {children}
                        </h1>
                      ),
                      h2: ({ children, ...props }) => (
                        <h2 className="text-base font-semibold mb-2" {...props}>
                          {children}
                        </h2>
                      ),
                      h3: ({ children, ...props }) => (
                        <h3 className="text-sm font-semibold mb-1" {...props}>
                          {children}
                        </h3>
                      ),
                    }}
                    >
                      {message.content}
                    </ReactMarkdown>
                  )}
                </div>
              ) : (
                <p className="text-sm">{message.content}</p>
              )}
              <p className={`text-xs mt-1 ${
                message.sender === "user" 
                  ? "text-primary-foreground/70" 
                  : "text-muted-foreground"
              }`}>
                {message.timestamp.toLocaleTimeString()}
              </p>
            </Card>
            {message.sender === "user" && (
              <div className="flex-shrink-0 w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                <User className="h-4 w-4 text-muted-foreground" />
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t p-4">
        <div className="flex gap-2">
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={!selectedSourceId ? "Please select a source first..." : "Type your message..."}
            onKeyPress={handleKeyPress}
            className="flex-1"
            disabled={!selectedSourceId || isLoading}
          />
          <Button 
            onClick={handleSendMessage} 
            disabled={!input.trim() || !selectedSourceId || isLoading}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}

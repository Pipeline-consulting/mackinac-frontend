import { useState, useEffect, useRef } from "react";
import { Button } from "../components/ui/button";
import { Textarea } from "../components/ui/textarea";
import { Send, Bot } from "lucide-react";
import { Avatar, AvatarFallback } from "../components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "../hooks/use-toast";
import { api } from "../lib/api";

export default function ChatAgentDetailsPage() {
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

  const systemPrompt = `You are a helpful AI assistant designed to provide general assistance and conversation. You are knowledgeable, friendly, and aim to be as helpful as possible to users.

Key capabilities:
- Answer questions on a wide variety of topics
- Provide explanations and clarifications
- Help with problem-solving and decision-making
- Engage in thoughtful conversation
- Offer suggestions and recommendations

Guidelines:
- Be concise but thorough in your responses
- Ask clarifying questions when needed
- Admit when you don't know something
- Be respectful and professional at all times
- Focus on being genuinely helpful to the user`;

  // Generate conversation ID on component mount
  useEffect(() => {
    const generateConversationId = () => {
      const timestamp = Date.now();
      const randomStr = Math.random().toString(36).substring(2, 9);
      return `chat_conv_${timestamp}_${randomStr}`;
    };
    
    setConversationId(generateConversationId());
    
    // Add initial greeting message
    setMessages([{
      id: `agent-greeting-${Date.now()}`,
      content: "Hello! I'm your general-purpose chat assistant. I'm here to help you with questions, discussions, or any other assistance you might need. How can I help you today?",
      sender: "agent"
    }]);
  }, []);

  // Auto scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    if (!message.trim() || !user?.id || isLoadingMessage) return;
    
    const userMessage = {
      id: `user-${Date.now()}`,
      content: message,
      sender: "user" as const
    };
    
    // Clear input and add user message immediately
    setMessage("");
    setMessages(prev => [...prev, userMessage]);
    
    // Force immediate scroll after user message
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, 0);
    
    // Add typing indicator after a brief delay
    setTimeout(() => {
      setMessages(prev => [
        ...prev,
        {
          id: `typing-${Date.now()}`,
          content: "typing...",
          sender: "agent" as const
        }
      ]);
    }, 100);
    
    setIsLoadingMessage(true);
    
    try {
      // For the chat agent, we'll use a general chat endpoint or simulate response
      // Since this is a general chat agent, we'll use the existing chat API with a general source
      const data = await api.sendChatMessage({
        user_id: user.id,
        query: userMessage.content,
        conversation_id: conversationId,
        source_id: "general-chat" // Use a general source ID for the chat agent
      });
      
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
            content: "I'm sorry, there was an error processing your message. Please try again.",
            sender: "agent"
          }
        ];
      });
    } finally {
      setIsLoadingMessage(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold mb-2">Chat Agent</h1>
        <p className="text-muted-foreground">General-purpose conversational AI assistant</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-200px)]">
        {/* Left Panel - System Prompt */}
        <div className="space-y-4">
          <div className="bg-card rounded-lg border p-6 h-full">
            <h2 className="text-lg font-semibold mb-4">System Prompt</h2>
            <div className="space-y-4">
              <div className="bg-muted/50 rounded-lg p-4">
                <pre className="text-sm whitespace-pre-wrap font-mono text-muted-foreground">
                  {systemPrompt}
                </pre>
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel - Chat Interface */}
        <div className="flex flex-col bg-card rounded-lg border h-full">
          {/* Chat Header */}
          <div className="p-4 border-b">
            <div className="flex items-center gap-3">
              <Avatar className="h-8 w-8">
                <AvatarFallback className="bg-primary text-primary-foreground">
                  CHT
                </AvatarFallback>
              </Avatar>
              <div>
                <h3 className="font-medium">Chat Agent</h3>
                <p className="text-sm text-muted-foreground">Online</p>
              </div>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.sender === "user" ? "flex-row-reverse" : ""}`}
              >
                <Avatar className="h-8 w-8 flex-shrink-0">
                  <AvatarFallback className={msg.sender === "agent" ? "bg-primary text-primary-foreground" : "bg-secondary"}>
                    {msg.sender === "agent" ? <Bot className="h-4 w-4" /> : user?.email?.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div
                  className={`rounded-lg px-4 py-2 max-w-[80%] ${
                    msg.sender === "user"
                      ? "bg-primary text-primary-foreground ml-auto"
                      : "bg-muted"
                  }`}
                >
                  {msg.content === "typing..." ? (
                    <div className="flex items-center gap-1">
                      <div className="flex gap-1">
                        <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.3s]"></div>
                        <div className="w-2 h-2 bg-current rounded-full animate-bounce [animation-delay:-0.15s]"></div>
                        <div className="w-2 h-2 bg-current rounded-full animate-bounce"></div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-sm whitespace-pre-wrap">{msg.content}</div>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Message Input */}
          <div className="p-4 border-t">
            <div className="flex gap-2">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder="Type your message..."
                className="flex-1 min-h-[40px] max-h-[120px] resize-none"
                disabled={isLoadingMessage}
              />
              <Button
                onClick={sendMessage}
                disabled={!message.trim() || isLoadingMessage}
                size="icon"
                className="h-10 w-10 flex-shrink-0"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
import React, { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Send, Loader2, MessageCircle } from "lucide-react";
import { toast } from "@/components/ui/use-toast";
import { formatLocalTime } from "@/utils/dateUtils";
import { useSmartScroll } from "@/hooks/useSmartScroll";
import { ChatScrollButton } from "@/components/ChatScrollButton";

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

interface RegulationChatDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  regulation: {
    id: string;
    title: string;
    regulationId: string;
    description: string;
    fullContent?: string;
  } | null;
}

export function RegulationChatDialog({ open, onOpenChange, regulation }: RegulationChatDialogProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // Smart scroll hook
  const { scrollToBottom, showScrollButton, handleUserScroll, startStreaming, stopStreaming } = useSmartScroll({
    scrollAreaRef,
    threshold: 200,
    throttleMs: 150,
    streamingThrottleMs: 300,
    dependencies: [messages]
  });

  // Initialize chat with welcome message when dialog opens
  useEffect(() => {
    if (open && regulation && messages.length === 0) {
      const welcomeMessage: ChatMessage = {
        id: 'welcome',
        role: 'assistant',
        content: `Hello! I'm here to help you understand "${regulation.title}" (${regulation.regulationId}). You can ask me questions about this regulation's content, requirements, implications, or anything else related to it. What would you like to know?`,
        timestamp: new Date()
      };
      setMessages([welcomeMessage]);
    }
  }, [open, regulation, messages.length]);

  // Auto-scroll is now handled by useSmartScroll hook

  const sendMessage = async () => {
    if (!inputValue.trim() || !regulation || isLoading) return;

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: inputValue.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInputValue('');
    
    // Instant scroll for user's own message
    scrollToBottom(true, 'instant');
    
    setIsLoading(true);
    
    // Start streaming mode for gentle auto-scroll
    startStreaming();

    try {
      // For now, we'll create a mock response
      // In a real implementation, this would call an AI service
      const mockResponse = generateMockResponse(userMessage.content, regulation);
      
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));

      const assistantMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: mockResponse,
        timestamp: new Date()
      };

      setMessages(prev => [...prev, assistantMessage]);
      
      // Stop streaming and do final scroll
      stopStreaming();
    } catch (error) {
      console.error('Error sending message:', error);
      toast({
        title: "Error",
        description: "Failed to get response. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      stopStreaming();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const formatTime = (date: Date) => {
    return formatLocalTime(date);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            Chat about {regulation?.title}
          </DialogTitle>
          <p className="text-sm text-muted-foreground">
            Ask questions about regulation {regulation?.regulationId}
          </p>
        </DialogHeader>
        
        <div className="flex-1 flex flex-col gap-4 min-h-0">
          <ScrollArea className="flex-1 pr-4">
            <div ref={scrollAreaRef} onScroll={handleUserScroll} className="space-y-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] rounded-lg px-3 py-2 ${
                      message.role === 'user'
                        ? 'bg-shakespeare-500 text-white'
                        : 'bg-muted text-foreground'
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                    <p className={`text-xs mt-1 opacity-70 ${
                      message.role === 'user' ? 'text-white/70' : 'text-muted-foreground'
                    }`}>
                      {formatTime(message.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
              {isLoading && (
                <div className="flex justify-start">
                  <div className="bg-muted text-foreground rounded-lg px-3 py-2 flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm">Thinking...</span>
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>
          
          {/* Scroll to Bottom Button */}
          <ChatScrollButton 
            show={showScrollButton} 
            onClick={() => scrollToBottom(true, 'fast')} 
          />
          
          <div className="flex gap-2">
            <Input
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask a question about this regulation..."
              disabled={isLoading}
              className="flex-1"
            />
            <Button
              onClick={sendMessage}
              disabled={!inputValue.trim() || isLoading}
              size="sm"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// Mock response generator - in a real implementation, this would be replaced with AI service
function generateMockResponse(userMessage: string, regulation: any): string {
  const lowerMessage = userMessage.toLowerCase();
  
  if (lowerMessage.includes('what') && (lowerMessage.includes('about') || lowerMessage.includes('is'))) {
    return `This regulation (${regulation.regulationId}) titled "${regulation.title}" is part of the ${regulation.department} regulatory framework. ${regulation.description}`;
  }
  
  if (lowerMessage.includes('requirement') || lowerMessage.includes('must') || lowerMessage.includes('need')) {
    return `Based on the regulation content, there are several key requirements and compliance measures. The regulation establishes specific standards and procedures that must be followed. Would you like me to elaborate on any particular aspect of the requirements?`;
  }
  
  if (lowerMessage.includes('when') && (lowerMessage.includes('effective') || lowerMessage.includes('apply'))) {
    return `This regulation became effective on ${regulation.effective || 'the specified date in the filing'}. The implementation timeline and effective dates are important for compliance planning.`;
  }
  
  if (lowerMessage.includes('penalty') || lowerMessage.includes('violation') || lowerMessage.includes('enforcement')) {
    return `Enforcement and penalties for non-compliance with this regulation are typically outlined in the enforcement section. Violations may result in fines, license suspension, or other regulatory actions depending on the severity and nature of the violation.`;
  }
  
  if (lowerMessage.includes('help') || lowerMessage.includes('explain') || lowerMessage.includes('understand')) {
    return `I'm here to help you understand this regulation! You can ask me about specific sections, requirements, compliance procedures, timelines, or any other aspects of "${regulation.title}". What specific area would you like me to explain?`;
  }
  
  // Default response
  return `That's a great question about "${regulation.title}". Based on the regulation content, I can provide information about the specific requirements, compliance procedures, and implications. Could you be more specific about what aspect you'd like to know more about?`;
}
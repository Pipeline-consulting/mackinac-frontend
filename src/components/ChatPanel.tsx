import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, Paperclip, FileText, Image as ImageIcon, File, ThumbsUp, ThumbsDown, Copy, X, MessageCircle, ExternalLink } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import type { APISource } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { supabase } from "@/integrations/supabase/client";
import { normalizeInternalLinks } from "@/utils/linkTransform";
import { useSmartScroll } from "@/hooks/useSmartScroll";
import { ChatScrollButton } from "@/components/ChatScrollButton";

interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  previewUrl?: string;
}

interface Message {
  id: string;
  content: string;
  sender: "user" | "ai";
  timestamp: Date;
  attachments?: FileAttachment[];
  feedback?: {
    liked?: boolean;
    feedbackText?: string;
  };
  isStreaming?: boolean;
  sources?: any[];
  metadata?: any;
  references?: string | null;
}

interface ChatPanelProps {
  regulation?: {
    id: string;
    title: string;
    regulationId: string;
    sourceId?: string;
  };
  isCollapsed?: boolean;
  onToggle?: () => void;
}

export function ChatPanel({ regulation, isCollapsed = false, onToggle }: ChatPanelProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Feedback state
  const [feedbackDialog, setFeedbackDialog] = useState<{
    open: boolean;
    messageId: string | null;
    feedbackId: string | null;
    feedbackType: 'positive' | 'negative' | null;
  }>({
    open: false,
    messageId: null,
    feedbackId: null,
    feedbackType: null
  });
  const [feedbackText, setFeedbackText] = useState("");
  const { toast } = useToast();
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Smart scroll hook
  const { scrollToBottom, showScrollButton, handleUserScroll, startStreaming, stopStreaming, resetForNewMessage } = useSmartScroll({
    scrollAreaRef: chatContainerRef,
    threshold: 200,
    throttleMs: 150,
    streamingThrottleMs: 300,
    dependencies: [messages]
  });

  // Load sources and initialize chat
  useEffect(() => {
    const loadSources = async () => {
      try {
        const sourcesData = await api.getSources();
        const sortedSources = sourcesData.sort((a, b) => {
          if (a.name === "Combined MCL And MAC") return -1;
          if (b.name === "Combined MCL And MAC") return 1;
          return 0;
        });
        setSources(sortedSources);
        
        // Set default source - prefer regulation's source if available
        if (regulation?.sourceId && sortedSources.find(s => s.id === regulation.sourceId)) {
          setSelectedSourceId(regulation.sourceId);
        } else if (sortedSources.length > 0) {
          const combinedSource = sortedSources.find(source => source.name === "Combined MCL And MAC");
          setSelectedSourceId(combinedSource ? combinedSource.id : sortedSources[0].id);
        }

        // Generate conversation ID
        setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);

        // Initialize with regulation context if provided
        if (regulation) {
          const contextMessage = `Ask me questions about "${regulation.title}" (Section ${regulation.regulationId}).`;
          setMessages([{
            id: "ai-greeting",
            content: contextMessage,
            sender: "ai",
            timestamp: new Date()
          }]);
        } else {
          setMessages([{
            id: "ai-greeting",
            content: "Hello! I'm your AI assistant. Ask me anything about regulations.",
            sender: "ai",
            timestamp: new Date()
          }]);
        }
      } catch (error) {
        console.error('Failed to load sources:', error);
      } finally {
        setIsLoadingSources(false);
      }
    };
    loadSources();
  }, [regulation]);

  // Handle sending messages
  const handleSendMessage = async () => {
    if (!input.trim() || !selectedSourceId || !user?.id || isLoading) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      content: input.trim(),
      sender: "user",
      timestamp: new Date(),
      attachments: selectedFiles.length > 0 ? await uploadFilesToSupabase() : undefined
    };

    setMessages(prev => [...prev, userMessage]);
    resetForNewMessage();
    setInput("");
    setSelectedFiles([]);
    
    setIsLoading(true);
    
    // Start streaming mode for gentle auto-scroll
    startStreaming();

    const aiMessageId = `ai-${Date.now()}`;
    const aiMessage: Message = {
      id: aiMessageId,
      content: "",
      sender: "ai",
      timestamp: new Date(),
      isStreaming: true
    };

    setMessages(prev => [...prev, aiMessage]);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: user.id,
          query: userMessage.content,
          conversation_id: conversationId,
          source_id: selectedSourceId,
          attachments: userMessage.attachments
        })
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let aiContent = "";

      if (reader) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;

            const chunk = decoder.decode(value);
            const lines = chunk.split('\n');

            for (const line of lines) {
              if (line.startsWith('data: ')) {
                const data = line.slice(6).trim();
                if (data === '[DONE]') continue;
                
                try {
                  const parsed = JSON.parse(data);
                  if (parsed.content) {
                    aiContent += parsed.content;
                    setMessages(prev => prev.map(msg => 
                      msg.id === aiMessageId 
                        ? { ...msg, content: aiContent, isStreaming: true }
                        : msg
                    ));
                  }
                } catch (e) {
                  // Skip invalid JSON
                }
              }
            }
          }
        } finally {
          reader.releaseLock();
        }
      }

      // Mark streaming as complete
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessageId 
          ? { ...msg, content: aiContent, isStreaming: false }
          : msg
      ));
      
      // Stop streaming and do final scroll
      stopStreaming();

    } catch (error) {
      console.error('Error sending message:', error);
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessageId 
          ? { 
              ...msg, 
              content: "Sorry, I encountered an error. Please try again.", 
              isStreaming: false 
            }
          : msg
      ));
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
      stopStreaming();
    }
  };

  // Handle key press
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Upload files to Supabase
  const uploadFilesToSupabase = async (): Promise<FileAttachment[]> => {
    if (selectedFiles.length === 0) return [];

    setUploadingFiles(true);
    const attachments: FileAttachment[] = [];

    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) throw new Error('User not authenticated');
      
      for (const file of selectedFiles) {
        const fileName = `${user.id}/${conversationId}/${Date.now()}_${file.name}`;
        
        const { error } = await supabase.storage
          .from('chat-attachments')
          .upload(fileName, file);
        
        if (error) {
          console.error('Upload error:', error);
          continue;
        }
        
        const { data: { publicUrl } } = supabase.storage
          .from('chat-attachments')
          .getPublicUrl(fileName);
        
        attachments.push({
          id: `file-${Date.now()}-${Math.random()}`,
          name: file.name,
          size: file.size,
          type: file.type,
          url: publicUrl,
          previewUrl: file.type.startsWith('image/') ? publicUrl : undefined
        });
      }
    } catch (error) {
      console.error('Error uploading files:', error);
      toast({
        title: "Upload Error",
        description: "Failed to upload files. Please try again.",
        variant: "destructive",
      });
    } finally {
      setUploadingFiles(false);
    }

    return attachments;
  };

  // Handle feedback - Phase 1: Immediate save to database
  const handleThumbsUp = async (messageId: string) => {
    if (!user?.id) return;
    
    // Update UI immediately
    setMessages(prev => prev.map(msg => 
      msg.id === messageId 
        ? { ...msg, feedback: { ...msg.feedback, liked: true } }
        : msg
    ));

    // Find the message and corresponding user message
    const messageIndex = messages.findIndex(m => m.id === messageId);
    const aiMessage = messages[messageIndex];
    const userMessage = messages[messageIndex - 1];

    if (!aiMessage || !userMessage || userMessage.sender !== "user") return;

    try {
      // Immediately save feedback to database
      const { data, error } = await supabase.from("message_feedback").insert({
        user_id: user.id,
        conversation_id: conversationId,
        user_message: userMessage.content,
        agent_response: aiMessage.content,
        feedback_type: "positive",
        feedback_text: null,
      }).select().single();

      if (error) throw error;

      // Show confirmation and open dialog for optional comment
      toast({
        title: "Feedback recorded",
        description: "Thank you! You can add a comment if you'd like.",
      });

      setFeedbackDialog({ 
        open: true, 
        messageId, 
        feedbackId: data.id,
        feedbackType: 'positive'
      });
    } catch (error) {
      console.error("Error saving feedback:", error);
      toast({
        title: "Error",
        description: "Failed to save feedback. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleThumbsDown = async (messageId: string) => {
    if (!user?.id) return;
    
    // Update UI immediately
    setMessages(prev => prev.map(msg => 
      msg.id === messageId 
        ? { ...msg, feedback: { ...msg.feedback, liked: false } }
        : msg
    ));

    // Find the message and corresponding user message
    const messageIndex = messages.findIndex(m => m.id === messageId);
    const aiMessage = messages[messageIndex];
    const userMessage = messages[messageIndex - 1];

    if (!aiMessage || !userMessage || userMessage.sender !== "user") return;

    try {
      // Immediately save feedback to database
      const { data, error } = await supabase.from("message_feedback").insert({
        user_id: user.id,
        conversation_id: conversationId,
        user_message: userMessage.content,
        agent_response: aiMessage.content,
        feedback_type: "negative",
        feedback_text: null,
      }).select().single();

      if (error) throw error;

      // Show confirmation and open dialog for optional comment
      toast({
        title: "Feedback recorded",
        description: "Thank you! You can add a comment if you'd like.",
      });

      setFeedbackDialog({ 
        open: true, 
        messageId, 
        feedbackId: data.id,
        feedbackType: 'negative'
      });
    } catch (error) {
      console.error("Error saving feedback:", error);
      toast({
        title: "Error",
        description: "Failed to save feedback. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Phase 2: Optional comment addition (UPDATE existing feedback)
  const handleFeedbackSubmit = async () => {
    if (!feedbackDialog.feedbackId || !feedbackText.trim()) {
      // Close dialog without updating if no comment provided
      setFeedbackDialog({ open: false, messageId: null, feedbackId: null, feedbackType: null });
      setFeedbackText("");
      return;
    }

    try {
      // Update existing feedback record with comment
      const { error } = await supabase
        .from("message_feedback")
        .update({ feedback_text: feedbackText.trim() })
        .eq('id', feedbackDialog.feedbackId);

      if (error) throw error;

      // Update local state with feedback text
      setMessages(prev => prev.map(msg => 
        msg.id === feedbackDialog.messageId 
          ? { ...msg, feedback: { ...msg.feedback, feedbackText: feedbackText.trim() } }
          : msg
      ));

      toast({
        title: "Comment added",
        description: "Thank you for your detailed feedback!",
      });
      
      setFeedbackDialog({ open: false, messageId: null, feedbackId: null, feedbackType: null });
      setFeedbackText("");
    } catch (error) {
      console.error("Error updating feedback:", error);
      toast({
        title: "Error",
        description: "Failed to add comment. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Handle copy message
  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content);
    toast({
      title: "Copied",
      description: "Message copied to clipboard",
    });
  };

  if (isCollapsed) {
    return (
      <div className="w-12 border-l bg-background flex flex-col items-center py-4">
        <Button variant="ghost" size="sm" onClick={onToggle}>
          <MessageCircle className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full border-l bg-background">
      {/* Header */}
      <div className="p-4 border-b flex items-center justify-between">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4" />
          <span className="font-medium text-sm">AI Assistant</span>
        </div>
        {onToggle && (
          <Button variant="ghost" size="sm" onClick={onToggle}>
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Source selector */}
      <div className="p-4 border-b">
        <Select value={selectedSourceId} onValueChange={setSelectedSourceId} disabled={isLoadingSources}>
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Select data source..." />
          </SelectTrigger>
          <SelectContent>
            {sources.map((source) => (
              <SelectItem key={source.id} value={source.id}>
                {source.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        <div ref={chatContainerRef} onScroll={handleUserScroll} className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} className={`flex gap-3 ${message.sender === "user" ? "justify-end" : ""} ${message.sender === "ai" ? "animate-fade-in" : ""}`}>
              {message.sender === "ai" && (
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarFallback className="bg-primary text-primary-foreground">
                    <Bot className="h-4 w-4" />
                  </AvatarFallback>
                </Avatar>
              )}
              
              <div className={`flex flex-col gap-2 max-w-[80%] ${message.sender === "user" ? "items-end" : ""}`}>
                <div className={`rounded-lg p-3 ${
                  message.sender === "user" 
                    ? "bg-primary text-primary-foreground" 
                    : "bg-muted"
                }`}>
                  {message.sender === "ai" ? (
                    <div className="prose prose-sm max-w-none">
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          a: ({ children, href, ...props }) => (
                            <a 
                              href={normalizeInternalLinks(href)} 
                              target="_blank" 
                              rel="noopener noreferrer" 
                              className="text-blue-600 dark:text-blue-400 underline"
                              {...props}
                            >
                              {children}
                            </a>
                          )
                        }}
                      >
                        {message.content}
                      </ReactMarkdown>
                      {message.isStreaming && <Loader2 className="h-3 w-3 animate-spin inline ml-1" />}
                    </div>
                  ) : (
                    <p className="text-sm">{message.content}</p>
                  )}
                  
                  {message.attachments && message.attachments.length > 0 && (
                    <div className="mt-3">
                      <div className={`grid gap-2 ${message.attachments.length === 1 ? 'grid-cols-1 max-w-xs' : message.attachments.length === 2 ? 'grid-cols-2' : 'grid-cols-2'}`}>
                        {message.attachments.map((attachment) => {
                          const isImage = attachment.type.startsWith('image/');
                          const isPDF = attachment.type.includes('pdf');
                          return (
                            <a
                              key={attachment.id}
                              href={attachment.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group relative block overflow-hidden rounded-lg border border-border hover:border-primary/40 transition-all hover:shadow-md bg-muted/50"
                              title={`Open ${attachment.name}`}
                            >
                              <div className="aspect-square flex items-center justify-center overflow-hidden">
                                {isImage && attachment.previewUrl ? (
                                  <img
                                    src={attachment.previewUrl}
                                    alt={attachment.name}
                                    className="w-full h-full object-cover"
                                    loading="lazy"
                                  />
                                ) : (
                                  <div className="flex flex-col items-center justify-center p-6">
                                    {attachment.type.startsWith('image/') ? (
                                      <ImageIcon className="h-12 w-12 text-muted-foreground" />
                                    ) : attachment.type === 'text/plain' ? (
                                      <FileText className="h-12 w-12 text-muted-foreground" />
                                    ) : (
                                      <File className="h-12 w-12 text-muted-foreground" />
                                    )}
                                    {isPDF && (
                                      <span className="text-xs mt-2 text-muted-foreground font-medium">PDF</span>
                                    )}
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                                  <ExternalLink className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                </div>
                              </div>
                              <div className="p-2 border-t border-border">
                                <p className="text-xs font-medium truncate">{attachment.name}</p>
                              </div>
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
                
                {message.sender === "ai" && !message.isStreaming && (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => handleThumbsUp(message.id)}
                    >
                      <ThumbsUp className={`h-3 w-3 ${message.feedback?.liked === true ? "text-green-600" : ""}`} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => handleThumbsDown(message.id)}
                    >
                      <ThumbsDown className={`h-3 w-3 ${message.feedback?.liked === false ? "text-red-600" : ""}`} />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => handleCopyMessage(message.content)}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                  </div>
                )}
              </div>
              
              {message.sender === "user" && (
                <Avatar className="h-8 w-8 shrink-0">
                  <AvatarFallback>
                    <User className="h-4 w-4" />
                  </AvatarFallback>
                </Avatar>
              )}
            </div>
          ))}
        </div>
      </ScrollArea>

      {/* Scroll to Bottom Button */}
      <ChatScrollButton 
        show={showScrollButton} 
        onClick={() => scrollToBottom(true, 'fast')} 
      />

      {/* Input area */}
      <div className="p-4 border-t">
        {selectedFiles.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {selectedFiles.map((file, index) => (
              <div key={index} className="flex items-center gap-1 bg-muted rounded px-2 py-1">
                <span className="text-xs">{file.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-4 w-4 p-0"
                  onClick={() => setSelectedFiles(prev => prev.filter((_, i) => i !== index))}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        )}
        
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Type your message..."
              disabled={isLoading || !selectedSourceId}
              className="pr-10"
            />
            <Button
              variant="ghost"
              size="sm"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6 p-0"
              onClick={() => fileInputRef.current?.click()}
              disabled={isLoading}
            >
              <Paperclip className="h-3 w-3" />
            </Button>
          </div>
          <Button
            onClick={handleSendMessage}
            disabled={!input.trim() || isLoading || !selectedSourceId}
            size="sm"
          >
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
        
        <input
          ref={fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              setSelectedFiles(Array.from(e.target.files));
            }
          }}
        />
      </div>

      {/* Feedback Dialog */}
      <Dialog open={feedbackDialog.open} onOpenChange={(open) => {
        if (!open) {
          setFeedbackDialog({ open: false, messageId: null, feedbackId: null, feedbackType: null });
          setFeedbackText("");
        }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a comment (optional)</DialogTitle>
            <DialogDescription>
              Your {feedbackDialog.feedbackType === 'positive' ? 'positive' : 'negative'} feedback has been recorded. 
              You can add additional details if you'd like.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={feedbackText}
            onChange={(e) => setFeedbackText(e.target.value)}
            placeholder="Share more details about your experience..."
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button 
              variant="outline" 
              onClick={() => {
                setFeedbackDialog({ open: false, messageId: null, feedbackId: null, feedbackType: null });
                setFeedbackText("");
              }}
            >
              Skip
            </Button>
            <Button 
              onClick={handleFeedbackSubmit}
              disabled={!feedbackText.trim()}
            >
              Add Comment
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
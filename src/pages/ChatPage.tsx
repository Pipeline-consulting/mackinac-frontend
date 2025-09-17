import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, History, Clock, X, Plus, Paperclip, FileText, Image as ImageIcon, File, Download, ThumbsUp, ThumbsDown, Copy } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { supabase } from "../lib/supabase";
import type { APISource } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSearchParams } from "react-router-dom";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';

interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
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
}

export default function ChatPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  
  // New chat interaction pattern state
  const [currentConversation, setCurrentConversation] = useState<{ question: Message | null; answer: Message | null }>({ question: null, answer: null });
  const [conversationHistory, setConversationHistory] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [currentStreamingMessageId, setCurrentStreamingMessageId] = useState<string | null>(null);
  const topSectionRef = useRef<HTMLDivElement>(null);
  const historySectionRef = useRef<HTMLDivElement>(null);

  // History drawer state (for saved conversations)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedConversations, setSavedConversations] = useState<Array<{
    id: string;
    title: string;
    date: string;
    sourceTitle: string;
    sourceId: string;
    messages: Message[];
  }>>([]);

  // Typing animation state
  const [isTyping, setIsTyping] = useState(false);
  const [typingMessageId, setTypingMessageId] = useState<string | null>(null);
  
  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Feedback state
  const [feedbackDialog, setFeedbackDialog] = useState<{ open: boolean; messageId: string | null }>({ open: false, messageId: null });
  const [feedbackText, setFeedbackText] = useState("");
  const { toast } = useToast();

  // Function to set greeting message
  const startTypingGreeting = (customMessage?: string) => {
    const messageId = "ai-greeting";
    const fullMessage = customMessage || "Hello! I'm your AI assistant. Please select a source and ask me anything about Michigan regulations.";

    setCurrentConversation({
      question: null,
      answer: {
        id: messageId,
        content: fullMessage,
        sender: "ai",
        timestamp: new Date()
      }
    });
    setIsTyping(false);
    setTypingMessageId(null);
  };

  // Load sources
  useEffect(() => {
    const loadSources = async () => {
      try {
        setIsLoadingSources(true);
        const sourcesData = await api.getSources();
        setSources(sourcesData);
      } catch (error) {
        console.error("Error loading sources:", error);
        toast({
          title: "Error",
          description: "Failed to load sources. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoadingSources(false);
      }
    };

    loadSources();
  }, [toast]);

  // Initial setup
  useEffect(() => {
    const question = searchParams.get("q");
    const source = searchParams.get("source");
    
    if (question && source) {
      setSelectedSourceId(source);
      setInput(question);
    } else {
      startTypingGreeting();
    }
  }, [searchParams]);

  // Function to move current conversation to history
  const moveCurrentToHistory = useCallback(() => {
    if (currentConversation.question && currentConversation.answer) {
      setConversationHistory(prev => [...prev, currentConversation.question!, currentConversation.answer!]);
    } else if (currentConversation.question) {
      setConversationHistory(prev => [...prev, currentConversation.question!]);
    } else if (currentConversation.answer) {
      setConversationHistory(prev => [...prev, currentConversation.answer!]);
    }
  }, [currentConversation]);

  // Function to scroll to top
  const scrollToTop = useCallback(() => {
    if (topSectionRef.current) {
      topSectionRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const handleSendMessage = async () => {
    if ((!input.trim() && selectedFiles.length === 0) || !selectedSourceId) return;
    
    // Move current conversation to history if it exists
    moveCurrentToHistory();

    setIsLoading(true);
    const messageId = `msg_${Date.now()}`;
    let attachments: FileAttachment[] = [];

    try {
      // Handle file uploads
      if (selectedFiles.length > 0) {
        setUploadingFiles(true);
        attachments = await uploadFilesToSupabase(selectedFiles);
        setSelectedFiles([]);
      }

      // Create user message
      const userMessage: Message = {
        id: messageId,
        content: input,
        sender: "user",
        timestamp: new Date(),
        attachments: attachments.length > 0 ? attachments : undefined,
      };

      // Create AI response message (initially streaming)
      const aiResponseId = `ai_${Date.now()}`;
      const aiMessage: Message = {
        id: aiResponseId,
        content: "",
        sender: "ai",
        timestamp: new Date(),
        isStreaming: true,
      };

      // Set current conversation with user question and streaming AI response
      setCurrentConversation({
        question: userMessage,
        answer: aiMessage
      });

      setCurrentStreamingMessageId(aiResponseId);
      setInput("");
      setUploadingFiles(false);
      
      // Scroll to top for new conversation
      scrollToTop();

      // Start streaming response
      const selectedSource = sources.find(s => s.id === selectedSourceId);
      
      // Get access token from Supabase session
      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      
      const response = await fetch(`${API_BASE_URL}/chat/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken && { "Authorization": `Bearer ${accessToken}` }),
        },
        body: JSON.stringify({
          message: input,
          source_id: selectedSourceId,
          conversation_id: conversationId,
          attachments: attachments.length > 0 ? attachments : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value);
          const lines = chunk.split('\n');


          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const data = line.slice(6);
              if (data === '[DONE]') continue;
              
              try {
                const parsed = JSON.parse(data);
                if (parsed.content) {
                  accumulatedContent += parsed.content;
                  
                  // Update the current conversation's AI response
                  setCurrentConversation(prev => ({
                    ...prev,
                    answer: prev.answer ? {
                      ...prev.answer,
                      content: accumulatedContent,
                      sources: parsed.sources || prev.answer.sources,
                      metadata: parsed.metadata || prev.answer.metadata,
                    } : null
                  }));
                }
              } catch (e) {
                console.error("Error parsing SSE data:", e);
              }
            }
          }
        }
      }

      // Mark streaming as complete
      setCurrentConversation(prev => ({
        ...prev,
        answer: prev.answer ? {
          ...prev.answer,
          isStreaming: false
        } : null
      }));

    } catch (error) {
      console.error("Error sending message:", error);
      toast({
        title: "Error",
        description: "Failed to send message. Please try again.",
        variant: "destructive",
      });
      
      // Remove the failed message
      setCurrentConversation({ question: null, answer: null });
    } finally {
      setIsLoading(false);
      setCurrentStreamingMessageId(null);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const uploadFilesToSupabase = async (files: File[]): Promise<FileAttachment[]> => {
    const { supabase } = await import('../lib/supabase');
    const attachments: FileAttachment[] = [];

    for (const file of files) {
      const fileName = `${user!.id}/${conversationId}/${Date.now()}_${file.name}`;
      const { data, error } = await supabase.storage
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
        id: Date.now().toString() + Math.random(),
        name: file.name,
        size: file.size,
        type: file.type,
        url: publicUrl
      });
    }

    return attachments;
  };

  const handleThumbsUp = (messageId: string) => {
    // Update message feedback in current conversation or history
    if (currentConversation.answer?.id === messageId) {
      setCurrentConversation(prev => ({
        ...prev,
        answer: prev.answer ? {
          ...prev.answer,
          feedback: { ...prev.answer.feedback, liked: true }
        } : null
      }));
    } else {
      setConversationHistory(prev => 
        prev.map(msg => 
          msg.id === messageId 
            ? { ...msg, feedback: { ...msg.feedback, liked: true }}
            : msg
        )
      );
    }
  };

  const handleThumbsDown = (messageId: string) => {
    if (currentConversation.answer?.id === messageId) {
      setCurrentConversation(prev => ({
        ...prev,
        answer: prev.answer ? {
          ...prev.answer,
          feedback: { ...prev.answer.feedback, liked: false }
        } : null
      }));
    } else {
      setConversationHistory(prev => 
        prev.map(msg => 
          msg.id === messageId 
            ? { ...msg, feedback: { ...msg.feedback, liked: false }}
            : msg
        )
      );
    }
    
    setFeedbackDialog({ open: true, messageId });
  };

  const handleFeedbackSubmit = async () => {
    // Submit feedback logic
    setFeedbackDialog({ open: false, messageId: null });
    setFeedbackText("");
    toast({
      title: "Feedback Submitted",
      description: "Thank you for your feedback!",
    });
  };

  const handleCopyMessage = (content: string) => {
    navigator.clipboard.writeText(content);
    toast({
      title: "Copied",
      description: "Message content copied to clipboard",
    });
  };

  // Utility functions
  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith("image/")) return ImageIcon;
    if (fileType.includes("pdf")) return FileText;
    return File;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setSelectedFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  // Message rendering component
  const MessageBubble = ({ message }: { message: Message }) => (
    <div className={`flex gap-3 ${message.sender === "user" ? "justify-end" : "justify-start"} transition-all duration-200 ease-out`}>
      {message.sender === "ai" && (
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
          <Bot className="h-4 w-4 text-primary-foreground" />
        </div>
      )}
      {message.sender === "user" ? (
        <div className={`max-w-md p-3 rounded-lg bg-shakespeare-500 text-primary-foreground`}>
          {message.content && <p className="text-sm">{message.content}</p>}
          {message.attachments && message.attachments.length > 0 && (
            <div className={`space-y-2 ${message.content ? 'mt-2' : ''}`}>
              {message.attachments.map((attachment) => {
                const FileIcon = getFileIcon(attachment.type);
                return (
                  <div key={attachment.id} className="flex items-center gap-2 p-2 bg-primary-foreground/10 rounded border border-primary-foreground/20">
                    <FileIcon className="h-4 w-4 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{attachment.name}</p>
                      <p className="text-xs text-primary-foreground/70">{formatFileSize(attachment.size)}</p>
                    </div>
                    <a
                      href={attachment.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1 hover:bg-primary-foreground/10 rounded"
                    >
                      <Download className="h-3 w-3" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col max-w-2xl">
          <div className="p-3 bg-muted rounded-lg">
            <div className="text-sm prose prose-sm max-w-none dark:prose-invert">
              {message.isStreaming ? (
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-h-[20px]">
                    {message.content ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {message.content}
                      </ReactMarkdown>
                    ) : (
                      <div className="text-muted-foreground text-xs">Thinking...</div>
                    )}
                  </div>
                  <div className="flex space-x-1 pt-1 flex-shrink-0">
                    <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                    <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '150ms'}}></div>
                    <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '300ms'}}></div>
                  </div>
                </div>
              ) : (
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {message.content}
                </ReactMarkdown>
              )}
            </div>
          </div>
          
          {/* Sources */}
          {message.sources && message.sources.length > 0 && (
            <details className="mt-2 group">
              <summary className="cursor-pointer list-none">
                <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/30 transition-colors">
                  <div className="w-4 h-4 flex items-center justify-center">
                    <div className="w-0 h-0 border-l-[6px] border-l-blue-600 border-t-[4px] border-t-transparent border-b-[4px] border-b-transparent transition-transform group-open:rotate-90"></div>
                  </div>
                  <span className="text-sm font-medium text-blue-900 dark:text-blue-100">
                    📚 {message.sources.length} source{message.sources.length > 1 ? 's' : ''}
                  </span>
                </div>
              </summary>
              <div className="mt-2 space-y-1">
                {message.sources.map((source: any, index: number) => (
                  <div key={index} className="text-xs p-2 bg-gray-50 dark:bg-gray-800/50 rounded border-l-2 border-blue-400">
                    <div className="font-medium text-gray-900 dark:text-gray-100">
                      {index + 1}. {source.title || 'Untitled'}
                    </div>
                    {source.score && (
                      <div className="text-gray-500 dark:text-gray-400 text-[10px] mt-0.5">
                        Relevance: {(source.score * 100).toFixed(1)}%
                      </div>
                    )}
                    {source.content && (
                      <div className="text-gray-600 dark:text-gray-300 mt-1 text-[11px] leading-tight">
                        {source.content.slice(0, 150)}...
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
          
          {/* AI Message Actions */}
          {!message.isStreaming && (
            <div className="flex gap-2 mt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleThumbsUp(message.id)}
                className={`h-7 px-2 ${message.feedback?.liked === true ? 'bg-green-100 dark:bg-green-900/30' : ''}`}
              >
                <ThumbsUp className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleThumbsDown(message.id)}
                className={`h-7 px-2 ${message.feedback?.liked === false ? 'bg-red-100 dark:bg-red-900/30' : ''}`}
              >
                <ThumbsDown className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleCopyMessage(message.content)}
                className="h-7 px-2"
              >
                <Copy className="h-3 w-3" />
              </Button>
            </div>
          )}
        </div>
      )}
      {message.sender === "user" && (
        <div className="flex-shrink-0 w-8 h-8 rounded-full bg-shakespeare-500 flex items-center justify-center">
          <User className="h-4 w-4 text-white" />
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b p-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-gray-900">AI Assistant</h1>
          
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen(true)}
            >
              <History className="h-4 w-4 mr-2" />
              History
            </Button>
            
            <Button
              size="sm"
              onClick={() => {
                setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
                moveCurrentToHistory();
                setCurrentConversation({ question: null, answer: null });
                startTypingGreeting();
              }}
              className="bg-shakespeare-500 hover:bg-shakespeare-600 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Chat
            </Button>
          </div>
        </div>

        {/* Source selector */}
        <div className="w-full max-w-sm">
          <Select value={selectedSourceId} onValueChange={setSelectedSourceId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={isLoadingSources ? "Loading sources..." : "Select a source"} />
            </SelectTrigger>
            <SelectContent>
              {sources.map(source => (
                <SelectItem key={source.id} value={source.id}>
                  {source.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      
      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Current Conversation Section */}
        <div ref={topSectionRef} className="bg-white border-b">
          <div className="p-4 space-y-4 min-h-[200px] max-h-[400px] overflow-y-auto">
            {currentConversation.question && (
              <MessageBubble message={currentConversation.question} />
            )}
            {currentConversation.answer && (
              <MessageBubble message={currentConversation.answer} />
            )}
            {!currentConversation.question && !currentConversation.answer && (
              <div className="text-center py-8 text-muted-foreground">
                <Bot className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>Select a source and ask me anything!</p>
              </div>
            )}
          </div>
        </div>

        {/* History Section */}
        {conversationHistory.length > 0 && (
          <div className="flex-1 overflow-hidden">
            <div className="p-4 bg-muted/50 border-b">
              <h3 className="text-sm font-medium text-muted-foreground">Previous Messages</h3>
            </div>
            <div ref={historySectionRef} className="flex-1 overflow-y-auto p-4 space-y-4">
              {conversationHistory.map(message => (
                <MessageBubble key={message.id} message={message} />
              ))}
            </div>
          </div>
        )}

        {/* Input Area */}
        <div className="bg-white border-t p-4">
          {/* File attachments preview */}
          {selectedFiles.length > 0 && (
            <div className="mb-4 p-3 bg-muted rounded-lg">
              <div className="flex items-center gap-2 mb-2">
                <Paperclip className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium text-muted-foreground">
                  {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} attached
                </span>
              </div>
              <div className="space-y-2">
                {selectedFiles.map((file, index) => {
                  const FileIcon = getFileIcon(file.type);
                  return (
                    <div key={index} className="flex items-center gap-2 p-2 bg-background rounded border">
                      <FileIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{file.name}</p>
                        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => removeFile(index)}
                        className="h-6 w-6 p-0 hover:bg-destructive hover:text-destructive-foreground"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex gap-2">
            <div className="flex items-center gap-2 flex-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || uploadingFiles}
                className="px-2"
              >
                <Paperclip className="h-4 w-4" />
              </Button>
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyPress}
                placeholder={!selectedSourceId ? "Please select a source first..." : "Type your message..."}
                className="flex-1"
                disabled={!selectedSourceId || uploadingFiles}
              />
            </div>
            <Button 
              onClick={handleSendMessage} 
              disabled={isLoading || uploadingFiles || (!input.trim() && selectedFiles.length === 0) || !selectedSourceId}
              size="sm"
              className="px-3"
            >
              {isLoading || uploadingFiles ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFileSelect}
            className="hidden"
            accept="image/*,.pdf,.doc,.docx,.txt"
          />
        </div>
      </div>

      {/* History Drawer */}
      <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
        <SheetContent side="right" className="w-[400px] sm:w-[500px]">
          <SheetHeader>
            <SheetTitle>Conversation History</SheetTitle>
            <SheetDescription>
              View your saved conversations
            </SheetDescription>
          </SheetHeader>
          
          <div className="mt-6 space-y-4">
            {savedConversations.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Clock className="h-12 w-12 text-muted-foreground mb-4" />
                <p className="text-muted-foreground">No saved conversations yet</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Your conversations will appear here
                </p>
              </div>
            ) : (
              savedConversations.map(conversation => (
                <div key={conversation.id} className="border rounded-lg px-5 py-3 hover:shadow-md transition-shadow bg-card">
                  <h3 className="font-medium text-sm truncate mb-1">
                    {conversation.title}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {conversation.date}
                  </p>
                </div>
              ))
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Feedback Dialog */}
      <Dialog open={feedbackDialog.open} onOpenChange={(open) => setFeedbackDialog({ open, messageId: feedbackDialog.messageId })}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Provide Feedback</DialogTitle>
            <DialogDescription>
              Help us improve by telling us what should have happened instead.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <Textarea
              placeholder="Please describe what you expected or what could be improved..."
              value={feedbackText}
              onChange={(e) => setFeedbackText(e.target.value)}
              className="min-h-[120px] resize-none"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setFeedbackDialog({ open: false, messageId: null });
                setFeedbackText("");
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleFeedbackSubmit}
              disabled={!feedbackText.trim()}
            >
              Submit Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

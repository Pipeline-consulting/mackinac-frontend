import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, History, Clock, X, Plus, Paperclip, FileText, Image as ImageIcon, File, Download, ThumbsUp, MessageSquare, Copy } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import type { APISource } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSearchParams } from "react-router-dom";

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
}
export default function ChatPage() {
  const {
    user
  } = useAuth();
  const [searchParams] = useSearchParams();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // History drawer state
  const [historyOpen, setHistoryOpen] = useState(false);
  const [conversationHistory, setConversationHistory] = useState<Array<{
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

  // Function to start typing animation for greeting message
  const startTypingGreeting = () => {
    const messageId = "ai-greeting";
    const fullMessage = "Hello! I'm your AI assistant. Please select a source and ask me anything about Michigan regulations.";

    // Start with empty message
    setMessages([{
      id: messageId,
      content: "",
      sender: "ai",
      timestamp: new Date()
    }]);
    setIsTyping(true);
    setTypingMessageId(messageId);

    // Type out the message character by character
    let currentIndex = 0;
    const typeInterval = setInterval(() => {
      if (currentIndex < fullMessage.length) {
        setMessages([{
          id: messageId,
          content: fullMessage.substring(0, currentIndex + 1),
          sender: "ai",
          timestamp: new Date()
        }]);
        currentIndex++;
      } else {
        clearInterval(typeInterval);
        setIsTyping(false);
        setTypingMessageId(null);
      }
    }, 30); // 30ms between each character
  };

  // Load conversation history from API
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (!user?.id || !selectedSourceId) return;
      
      try {
        // Get conversations filtered by the selected source
        const response = await api.getUserConversations(user.id, selectedSourceId);
        
        if (response.conversations && Array.isArray(response.conversations)) {
          // Filter for general chat conversations only (not feed conversations)
          const generalChatConversations = response.conversations
            .filter((conv: any) => conv.conversation_id.startsWith('conv_'))
            .map((conv: any) => ({
              id: conv.conversation_id,
              title: conv.last_message_preview?.slice(0, 50) + "..." || "New Conversation",
              date: new Date(conv.last_updated).toLocaleDateString(),
              sourceTitle: sources.find(s => s.id === selectedSourceId)?.name || "Unknown Source",
              sourceId: selectedSourceId,  
              messages: [] // We don't load full messages for history list
            }));
          
          setConversationHistory(generalChatConversations);
        }
      } catch (error) {
        console.error('Error loading conversation history:', error);
      }
    };

    loadConversationHistory();
  }, [user?.id, selectedSourceId, sources]);

  // Load sources on component mount and start typing animation
  useEffect(() => {
    const loadSources = async () => {
      try {
        const sourcesData = await api.getSources();
        setSources(sourcesData);
        // Set first source as default and start typing animation
        if (sourcesData.length > 0) {
          setSelectedSourceId(sourcesData[0].id);
          // Start typing animation only on initial load
          startTypingGreeting();
        }
      } catch (error) {
        console.error('Failed to load sources:', error);
      } finally {
        setIsLoadingSources(false);
      }
    };
    loadSources();
  }, []);

  // Generate new conversation ID when source changes (but not on initial load)
  useEffect(() => {
    if (selectedSourceId && !isLoadingSources) {
      // Only reset conversation if this is not the initial load
      if (messages.length > 0) {
        setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
        // Save previous conversation to history if it has meaningful content
        saveConversationToHistory();
        // Reset messages with typing animation
        startTypingGreeting();
      }
    }
  }, [selectedSourceId]);

  // Load conversation from URL parameter
  useEffect(() => {
    const conversationParam = searchParams.get('conversation');
    if (conversationParam && user?.id && !isLoadingConversation) {
      loadConversationFromAPI(conversationParam);
    }
  }, [searchParams, user?.id]);

  // Function to load conversation from API
  const loadConversationFromAPI = async (conversationId: string) => {
    if (!user?.id) return;
    
    setIsLoadingConversation(true);
    try {
      const conversation = await api.getConversation(user.id, conversationId);
      
      if (conversation && conversation.messages) {
        // Convert API messages to local Message format
        const convertedMessages: Message[] = conversation.messages.map((msg: any, index: number) => ({
          id: `${conversationId}-${index}`,
          content: msg.content,
          sender: msg.role === 'user' ? 'user' : 'ai',
          timestamp: new Date(msg.timestamp)
        }));
        
        setMessages(convertedMessages);
        setConversationId(conversationId);
        
        // For feed conversations, try to extract source info
        if (conversationId.startsWith('feed_conv_') && conversation.messages.length > 0) {
          // Look for source info in assistant messages
          const assistantMessage = conversation.messages.find((msg: any) => 
            msg.role === 'assistant' && msg.sources && msg.sources.length > 0
          );
          
          if (assistantMessage && assistantMessage.sources[0].source_id) {
            setSelectedSourceId(assistantMessage.sources[0].source_id);
          }
        }
      }
    } catch (error) {
      console.error('Error loading conversation:', error);
      // Fall back to creating a new conversation
      setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
      startTypingGreeting();
    } finally {
      setIsLoadingConversation(false);
    }
  };

  // Function to save conversation to history
  const saveConversationToHistory = () => {
    if (messages.length <= 1 || !selectedSourceId) return; // Don't save greeting-only conversations

    const selectedSource = sources.find(s => s.id === selectedSourceId);
    if (!selectedSource) return;
    const conversation = {
      id: conversationId,
      title: messages.find(m => m.sender === "user")?.content.slice(0, 50) + "..." || "New Conversation",
      date: new Date().toLocaleDateString(),
      sourceTitle: selectedSource.name,
      sourceId: selectedSourceId,
      messages: messages
    };
    const updatedHistory = [conversation, ...conversationHistory.filter(c => c.id !== conversationId)];
    setConversationHistory(updatedHistory);
    // Note: Conversation is automatically saved via the API when messages are sent
    // This local history is just for the UI state during the session
  };

  // Function to load conversation from history
  const loadConversation = async (conversation: typeof conversationHistory[0]) => {
    if (!user?.id) return;
    
    setHistoryOpen(false);
    setIsLoadingConversation(true);
    
    try {
      await loadConversationFromAPI(conversation.id);
    } catch (error) {
      console.error('Error loading conversation:', error);
    } finally {
      setIsLoadingConversation(false);
    }
  };

  // Function to delete conversation from history
  const deleteConversation = (conversationId: string) => {
    const updatedHistory = conversationHistory.filter(c => c.id !== conversationId);
    setConversationHistory(updatedHistory);
    // Note: We're just removing from local state for now
    // In a full implementation, you might want to call an API to delete the conversation
  };

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages]);
  // File handling functions
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    setSelectedFiles(prev => [...prev, ...files]);
  };

  const removeFile = (index: number) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return ImageIcon;
    if (fileType.includes('pdf')) return FileText;
    return File;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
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

  const handleSendMessage = async () => {
    if ((!input.trim() && selectedFiles.length === 0) || !selectedSourceId || !user || isLoading) return;
    setUploadingFiles(true);
    let attachments: FileAttachment[] = [];
    
    // Upload files if any are selected
    if (selectedFiles.length > 0) {
      try {
        attachments = await uploadFilesToSupabase(selectedFiles);
      } catch (error) {
        console.error('File upload failed:', error);
        setUploadingFiles(false);
        return;
      }
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      content: input || (attachments.length > 0 ? `Shared ${attachments.length} file(s)` : ''),
      sender: "user",
      timestamp: new Date(),
      attachments: attachments.length > 0 ? attachments : undefined
    };
    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setSelectedFiles([]);
    setUploadingFiles(false);
    setIsLoading(true);

    // Add thinking indicator after a brief moment
    setTimeout(() => {
      setMessages(prev => [...prev, {
        id: `thinking-${Date.now()}`,
        content: "Thinking...",
        sender: "ai",
        timestamp: new Date()
      }]);
    }, 100);
    try {
      const response = await api.sendChatMessage({
        user_id: user.id,
        query: input,
        conversation_id: conversationId,
        source_id: selectedSourceId
      });
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: response.response,
        sender: "ai",
        timestamp: new Date()
      };
      setMessages(prev => {
        const withoutThinking = prev.filter(msg => !msg.content.toLowerCase().includes("thinking"));
        const finalMessages = [...withoutThinking, aiMessage];

        // Save to history after successful response
        setTimeout(() => saveConversationToHistory(), 100);
        return finalMessages;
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

  // Feedback functions
  const handleThumbsUp = (messageId: string) => {
    setMessages(prev => prev.map(msg => 
      msg.id === messageId 
        ? { 
            ...msg, 
            feedback: { 
              ...msg.feedback, 
              liked: msg.feedback?.liked ? undefined : true 
            } 
          }
        : msg
    ));
  };

  const handleFeedbackSubmit = () => {
    if (!feedbackDialog.messageId) return;
    
    setMessages(prev => prev.map(msg => 
      msg.id === feedbackDialog.messageId 
        ? { 
            ...msg, 
            feedback: { 
              ...msg.feedback, 
              feedbackText: feedbackText 
            } 
          }
        : msg
    ));
    
    toast({
      title: "Feedback submitted",
      description: "Thank you for your feedback!",
    });
    
    setFeedbackDialog({ open: false, messageId: null });
    setFeedbackText("");
  };

  const handleCopyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast({
        title: "Copied to clipboard",
        description: "Message content has been copied.",
      });
    } catch (error) {
      toast({
        title: "Copy failed",
        description: "Unable to copy to clipboard.",
        variant: "destructive",
      });
    }
  };
  return <div className="h-screen flex flex-col bg-background">
      <div className="border-b p-4 flex items-center justify-between bg-white">
        <div className="w-[300px]">
          <Select value={selectedSourceId} onValueChange={setSelectedSourceId}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder={isLoadingSources ? "Loading sources..." : "Select a source"} />
            </SelectTrigger>
            <SelectContent>
              {sources.map(source => <SelectItem key={source.id} value={source.id} className="data-[highlighted]:bg-gray-100 dark:data-[highlighted]:bg-gray-800">
                  {source.name}
                </SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2">
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="hover:bg-mine-shaft-200 dark:hover:bg-mine-shaft-800 hover:text-foreground">
                <History className="h-4 w-4 mr-2" />
                History
              </Button>
            </SheetTrigger>
          <SheetContent side="right" className="w-[400px] sm:w-[500px]">
            <SheetHeader>
              <SheetTitle>Conversation History</SheetTitle>
              <SheetDescription>
                View and resume your previous conversations
              </SheetDescription>
            </SheetHeader>
            
            <div className="mt-6 space-y-4">
              {isLoadingConversation && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-6 w-6 animate-spin" />
                  <span className="ml-2 text-sm text-muted-foreground">Loading conversation...</span>
                </div>
              )}
              
              {conversationHistory.length === 0 ? <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No conversation history yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Start chatting to see your conversations here
                  </p>
                </div> : conversationHistory.map(conversation => <div key={conversation.id} className="border rounded-lg px-5 py-3 hover:shadow-md transition-shadow bg-card">
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0 cursor-pointer" onClick={() => loadConversation(conversation)}>
                        <h3 className="font-medium text-sm truncate mb-1">
                          {conversation.title}
                        </h3>
                        <p className="text-xs text-muted-foreground mb-2">
                          Type: {conversation.id.startsWith('feed_conv_') ? 'Feed Chat' : 'General Chat'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {conversation.date}
                        </p>
                      </div>
                      <button className="p-2 rounded-full hover:bg-mine-shaft-100 dark:hover:bg-mine-shaft-800 text-muted-foreground hover:text-destructive transition-colors" onClick={e => {
                    e.stopPropagation();
                    deleteConversation(conversation.id);
                  }} aria-label="Delete conversation">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>)}
            </div>
          </SheetContent>
        </Sheet>
        
        <Button size="sm" onClick={() => {
          // Generate new conversation ID and reset chat
          setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
          // Start typing animation
          startTypingGreeting();
        }}>
          <Plus className="h-4 w-4 mr-2" />
          New Chat
        </Button>
      </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
        {messages.map(message => <div key={message.id} className={`flex gap-3 ${message.sender === "user" ? "justify-end" : "justify-start"}`}>
            {message.sender === "ai" && <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>}
            {message.sender === "user" ? <div className={`max-w-md p-3 rounded-lg bg-primary text-primary-foreground`}>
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
                <p className="text-xs mt-1 text-primary-foreground/70">
                  {message.timestamp.toLocaleTimeString()}
                </p>
              </div> : <div className="flex gap-2 items-start max-w-2xl">
                <Card className="flex-1 p-3 bg-muted">
                  <div className="text-sm prose prose-sm max-w-none dark:prose-invert">
                    {message.content.toLowerCase().includes("thinking") ? <div className="flex items-center space-x-2">
                        <span className="text-sm">Thinking</span>
                        <div className="flex space-x-1">
                          <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse"></div>
                          <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{
                    animationDelay: '0.3s'
                  }}></div>
                          <div className="w-1.5 h-1.5 bg-current rounded-full animate-pulse" style={{
                    animationDelay: '0.6s'
                  }}></div>
                        </div>
                      </div> : <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                // Customize code blocks
                code: ({
                  node,
                  className,
                  children,
                  ...props
                }: any) => {
                  const match = /language-(\w+)/.exec(className || '');
                  const isInline = !match;
                  return !isInline ? <pre className="bg-muted p-2 rounded-md overflow-x-auto">
                              <code className={className} {...props}>
                                {children}
                              </code>
                            </pre> : <code className="bg-muted px-1 py-0.5 rounded text-xs" {...props}>
                              {children}
                            </code>;
                },
                // Customize links
                a: ({
                  children,
                  href,
                  ...props
                }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 dark:text-blue-400 underline" {...props}>
                            {children}
                          </a>,
                // Customize blockquotes
                blockquote: ({
                  children,
                  ...props
                }) => <blockquote className="border-l-4 border-primary pl-4 italic text-muted-foreground" {...props}>
                            {children}
                          </blockquote>,
                // Customize lists
                ul: ({
                  children,
                  ...props
                }) => <ul className="list-disc list-inside space-y-1" {...props}>
                            {children}
                          </ul>,
                ol: ({
                  children,
                  ...props
                }) => <ol className="list-decimal list-inside space-y-1" {...props}>
                            {children}
                          </ol>,
                // Customize headings
                h1: ({
                  children,
                  ...props
                }) => <h1 className="text-lg font-bold mb-2" {...props}>
                            {children}
                          </h1>,
                h2: ({
                  children,
                  ...props
                }) => <h2 className="text-base font-semibold mb-2" {...props}>
                            {children}
                          </h2>,
                h3: ({
                  children,
                  ...props
                }) => <h3 className="text-sm font-semibold mb-1" {...props}>
                            {children}
                          </h3>
              }}>
                        {message.content}
                      </ReactMarkdown>}
                  </div>
                  <p className="text-xs mt-1 text-muted-foreground">
                    {message.timestamp.toLocaleTimeString()}
                  </p>
                </Card>
                
                {/* AI Message Actions */}
                {!message.content.toLowerCase().includes("thinking") && (
                  <div className="flex flex-col gap-1 ml-2">
                    {/* Thumbs up (only show when liked or neutral) */}
                    {(!message.feedback?.liked || message.feedback?.liked === true) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleThumbsUp(message.id)}
                        className={`h-8 w-8 p-0 ${message.feedback?.liked ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary'}`}
                        title="Like this response"
                      >
                        <ThumbsUp className="h-4 w-4" />
                      </Button>
                    )}
                    
                    {/* Leave feedback */}
                    <Dialog open={feedbackDialog.open && feedbackDialog.messageId === message.id} onOpenChange={(open) => {
                      if (open) {
                        setFeedbackDialog({ open: true, messageId: message.id });
                      } else {
                        setFeedbackDialog({ open: false, messageId: null });
                        setFeedbackText("");
                      }
                    }}>
                      <DialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-primary"
                          title="Leave feedback"
                        >
                          <MessageSquare className="h-4 w-4" />
                        </Button>
                      </DialogTrigger>
                      <DialogContent>
                        <DialogHeader>
                          <DialogTitle>Leave Feedback</DialogTitle>
                          <DialogDescription>
                            Help us improve by sharing your thoughts on this response.
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <Textarea
                            placeholder="Share your feedback here..."
                            value={feedbackText}
                            onChange={(e) => setFeedbackText(e.target.value)}
                            rows={4}
                          />
                          <div className="flex justify-end gap-2">
                            <Button variant="outline" onClick={() => {
                              setFeedbackDialog({ open: false, messageId: null });
                              setFeedbackText("");
                            }}>
                              Cancel
                            </Button>
                            <Button onClick={handleFeedbackSubmit} disabled={!feedbackText.trim()}>
                              Submit Feedback
                            </Button>
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                    
                    {/* Copy message */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyMessage(message.content)}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-primary"
                      title="Copy message"
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>}
            {message.sender === "user" && <Avatar className="w-8 h-8">
                <AvatarImage src={user?.avatar_url} alt={user?.name || "User"} />
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {user?.name?.charAt(0)?.toUpperCase() || "U"}
                </AvatarFallback>
              </Avatar>}
          </div>)}
        <div ref={messagesEndRef} />
      </div>

      <div className="border-t p-4">
        {/* File Preview Area */}
        {selectedFiles.length > 0 && (
          <div className="mb-3 p-3 bg-muted rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-muted-foreground">
                {selectedFiles.length} file(s) selected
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
              disabled={!selectedSourceId || isLoading || uploadingFiles}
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
    </div>;
}
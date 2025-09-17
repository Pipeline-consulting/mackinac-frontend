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
  isStreaming?: boolean;
  sources?: any[];
  metadata?: any;
}

interface ConversationPair {
  question: Message;
  answer: Message;
}
export default function ChatPage() {
  const {
    user
  } = useAuth();
  const [searchParams] = useSearchParams();
  // New state structure for top-question pattern
  const [currentConversation, setCurrentConversation] = useState<{
    question: Message | null;
    answer: Message | null;
  }>({ question: null, answer: null });
  const [conversationHistory, setConversationHistory] = useState<ConversationPair[]>([]);
  
  // Legacy state for compatibility (will be phased out)
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [currentStreamingMessageId, setCurrentStreamingMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const historyEndRef = useRef<HTMLDivElement>(null);

  // History drawer state (legacy - for conversation history sidebar)
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savedConversationHistory, setSavedConversationHistory] = useState<Array<{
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

  // Function to set greeting message (no animation)
  const startTypingGreeting = (customMessage?: string) => {
    const messageId = "ai-greeting";
    const fullMessage = customMessage || "Hello! I'm your AI assistant. Please select a source and ask me anything about Michigan regulations.";

    // Set the answer in current conversation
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
          
          setSavedConversationHistory(generalChatConversations);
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
        
        // Sort sources to put "Combined MCL And MAC" at the top
        const sortedSources = sourcesData.sort((a, b) => {
          if (a.name === "Combined MCL And MAC") return -1;
          if (b.name === "Combined MCL And MAC") return 1;
          return 0;
        });
        
        setSources(sortedSources);
        // Set "Combined MCL And MAC" as default source if available, otherwise use first source
        if (sortedSources.length > 0) {
          const combinedSource = sortedSources.find(source => source.name === "Combined MCL And MAC");
          setSelectedSourceId(combinedSource ? combinedSource.id : sortedSources[0].id);
          
          // Only start default greeting if there's no message parameter in URL
          const messageParam = searchParams.get('message');
          if (!messageParam) {
            startTypingGreeting();
          }
        }
      } catch (error) {
        console.error('Failed to load sources:', error);
      } finally {
        setIsLoadingSources(false);
      }
    };
    loadSources();
  }, [searchParams]);

  // Generate new conversation ID when source changes (but not on initial load)
  useEffect(() => {
    if (selectedSourceId && !isLoadingSources) {
      // Only reset conversation if this is not the initial load
      if (currentConversation.question || currentConversation.answer) {
        setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
        // Save previous conversation to history if it has meaningful content
        saveCurrentConversationToHistory();
        // Reset with typing animation
        startTypingGreeting();
      }
    }
  }, [selectedSourceId]);

  // Load conversation from URL parameter and handle pre-filled message
  useEffect(() => {
    const conversationParam = searchParams.get('conversation');
    const messageParam = searchParams.get('message');
    
    if (conversationParam && user?.id && !isLoadingConversation) {
      loadConversationFromAPI(conversationParam);
    }
    
    // Handle pre-filled message parameter - use it as AI greeting instead of user input
    if (messageParam && sources.length > 0 && !conversationParam) {
      const decodedMessage = decodeURIComponent(messageParam);
      startTypingGreeting(decodedMessage);
    }
  }, [searchParams, user?.id, sources]);

  // Function to load conversation from API
  const loadConversationFromAPI = async (conversationId: string) => {
    if (!user?.id) return;
    
    setIsLoadingConversation(true);
    try {
      const conversation = await api.getConversation(user.id, conversationId);
      
      if (conversation && conversation.messages) {
        // Convert API messages to local Message format and organize into conversation pairs
        const convertedMessages: Message[] = conversation.messages.map((msg: any, index: number) => ({
          id: `${conversationId}-${index}`,
          content: msg.content,
          sender: msg.role === 'user' ? 'user' : 'ai',
          timestamp: new Date(msg.timestamp)
        }));
        
        // Organize messages into current conversation and history
        if (convertedMessages.length > 0) {
          const pairs: ConversationPair[] = [];
          let currentQuestion: Message | null = null;
          
          for (const msg of convertedMessages) {
            if (msg.sender === 'user') {
              currentQuestion = msg;
            } else if (msg.sender === 'ai' && currentQuestion) {
              pairs.push({ question: currentQuestion, answer: msg });
              currentQuestion = null;
            }
          }
          
          // Set the most recent pair as current, rest as history
          if (pairs.length > 0) {
            const mostRecent = pairs.pop()!;
            setCurrentConversation(mostRecent);
            setConversationHistory(pairs.reverse());
          }
        }
        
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

  // Function to save current conversation to history
  const saveCurrentConversationToHistory = () => {
    if (!currentConversation.question || !currentConversation.answer || !selectedSourceId) return;

    const newPair: ConversationPair = {
      question: currentConversation.question,
      answer: currentConversation.answer
    };
    
    setConversationHistory(prev => [newPair, ...prev]);
    setCurrentConversation({ question: null, answer: null });
  };

  // Legacy function for saved conversation history
  const saveConversationToHistory = () => {
    if (!currentConversation.question || !selectedSourceId) return;

    const selectedSource = sources.find(s => s.id === selectedSourceId);
    if (!selectedSource) return;
    const conversation = {
      id: conversationId,
      title: currentConversation.question.content.slice(0, 50) + "..." || "New Conversation",
      date: new Date().toLocaleDateString(),
      sourceTitle: selectedSource.name,
      sourceId: selectedSourceId,
      messages: [currentConversation.question, currentConversation.answer].filter(Boolean) as Message[]
    };
    const updatedHistory = [conversation, ...savedConversationHistory.filter(c => c.id !== conversationId)];
    setSavedConversationHistory(updatedHistory);
  };

  // Function to load conversation from history
  const loadConversation = async (conversation: typeof savedConversationHistory[0]) => {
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
    const updatedHistory = savedConversationHistory.filter(c => c.id !== conversationId);
    setSavedConversationHistory(updatedHistory);
  };

  // Auto-scroll behavior for current conversation (keep at top)
  useEffect(() => {
    // Always keep current conversation visible at top - no special scrolling needed
    // History section will be independently scrollable
  }, [currentConversation]);

  // Auto-scroll for history section when it updates
  useEffect(() => {
    if (historyEndRef.current) {
      const historyContainer = historyEndRef.current.parentElement;
      if (historyContainer) {
        // Keep scroll position when new items are added to history
        const shouldMaintainScroll = conversationHistory.length > 0;
        if (!shouldMaintainScroll) {
          historyEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
      }
    }
  }, [conversationHistory]);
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
    
    // If there's a current conversation, move it to history first
    if (currentConversation.question && currentConversation.answer) {
      saveCurrentConversationToHistory();
    }
    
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
    
    const messageText = input;
    
    // Set the new question at the top
    setCurrentConversation({
      question: userMessage,
      answer: null
    });
    
    setInput("");
    setSelectedFiles([]);
    setUploadingFiles(false);
    setIsLoading(true);

    // Create streaming AI message
    const aiMessageId = `ai-${Date.now()}`;
    const aiMessage: Message = {
      id: aiMessageId,
      content: "",
      sender: "ai",
      timestamp: new Date(),
      isStreaming: true
    };
    
    // Set the AI response as the answer
    setCurrentConversation(prev => ({
      question: prev.question,
      answer: aiMessage
    }));
    setCurrentStreamingMessageId(aiMessageId);

    // Use Server-Sent Events for streaming
    try {
      const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';
      const response = await fetch(`${API_BASE_URL}/chat-stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: user.id,
          query: messageText,
          conversation_id: conversationId || undefined,
          source_id: selectedSourceId || undefined
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      if (!reader) {
        throw new Error('No reader available');
      }

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';
        
        for (const line of lines) {
          if (line.trim() === '') continue;
          
          if (line.startsWith('event: ')) {
            const eventType = line.slice(7).trim();
            continue; // We'll handle based on data
          }
          
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              console.log('SSE data:', data);
              
              if (data.type === 'metadata' && data.conversation_id) {
                setConversationId(data.conversation_id);
              } else if (data.type === 'content' || data.content) {
                // Update the current conversation answer with new content
                setCurrentConversation(prev => ({
                  question: prev.question,
                  answer: prev.answer ? {
                    ...prev.answer,
                    content: prev.answer.content + data.content
                  } : null
                }));
              } else if (data.sources) {
                // Add sources to the current answer
                setCurrentConversation(prev => ({
                  question: prev.question,
                  answer: prev.answer ? {
                    ...prev.answer,
                    sources: data.sources
                  } : null
                }));
              } else if (data.type === 'done' || data.total_chunks) {
                // Mark streaming as complete
                setCurrentConversation(prev => ({
                  question: prev.question,
                  answer: prev.answer ? {
                    ...prev.answer,
                    isStreaming: false
                  } : null
                }));
                setIsLoading(false);
                setTimeout(() => saveConversationToHistory(), 100);
              } else if (data.type === 'error' || data.error) {
                // Handle error
                setMessages(prev => prev.map(msg => 
                  msg.id === aiMessageId
                    ? { 
                        ...msg, 
                        content: data.error || 'An error occurred while processing your message.', 
                        isStreaming: false 
                      }
                    : msg
                ));
                setIsLoading(false);
              }
            } catch (e) {
              console.error('Error parsing SSE data:', e);
            }
          }
        }
      }
    } catch (error) {
      console.error('Streaming error:', error);
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessageId
          ? { 
              ...msg, 
              content: 'Sorry, I encountered an error while processing your message. Please try again.', 
              isStreaming: false 
            }
          : msg
      ));
      setIsLoading(false);
    } finally {
      setCurrentStreamingMessageId(null);
    }
  };
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Feedback functions - Updated for new structure
  const handleThumbsUp = (messageId: string) => {
    // Update feedback in current conversation
    if (currentConversation.answer?.id === messageId) {
      setCurrentConversation(prev => ({
        question: prev.question,
        answer: prev.answer ? {
          ...prev.answer,
          feedback: {
            ...prev.answer.feedback,
            liked: prev.answer.feedback?.liked === true ? undefined : true
          }
        } : null
      }));
    }
    
    // Update feedback in conversation history
    setConversationHistory(prev => prev.map(pair => 
      pair.answer.id === messageId
        ? {
            ...pair,
            answer: {
              ...pair.answer,
              feedback: {
                ...pair.answer.feedback,
                liked: pair.answer.feedback?.liked === true ? undefined : true
              }
            }
          }
        : pair
    ));
  };

  const handleThumbsDown = (messageId: string) => {
    // Set the feedback state and open the dialog
    setFeedbackDialog({ open: true, messageId });
    
    // Update feedback in current conversation
    if (currentConversation.answer?.id === messageId) {
      setCurrentConversation(prev => ({
        question: prev.question,
        answer: prev.answer ? {
          ...prev.answer,
          feedback: {
            ...prev.answer.feedback,
            liked: prev.answer.feedback?.liked === false ? undefined : false
          }
        } : null
      }));
    }
    
    // Update feedback in conversation history
    setConversationHistory(prev => prev.map(pair => 
      pair.answer.id === messageId
        ? {
            ...pair,
            answer: {
              ...pair.answer,
              feedback: {
                ...pair.answer.feedback,
                liked: pair.answer.feedback?.liked === false ? undefined : false
              }
            }
          }
        : pair
    ));
  };

  const handleFeedbackSubmit = () => {
    if (!feedbackDialog.messageId) return;
    
    // Update feedback in current conversation
    if (currentConversation.answer?.id === feedbackDialog.messageId) {
      setCurrentConversation(prev => ({
        question: prev.question,
        answer: prev.answer ? {
          ...prev.answer,
          feedback: {
            ...prev.answer.feedback,
            feedbackText: feedbackText
          }
        } : null
      }));
    }
    
    // Update feedback in conversation history
    setConversationHistory(prev => prev.map(pair => 
      pair.answer.id === feedbackDialog.messageId
        ? {
            ...pair,
            answer: {
              ...pair.answer,
              feedback: {
                ...pair.answer.feedback,
                feedbackText: feedbackText
              }
            }
          }
        : pair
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
              
              {savedConversationHistory.length === 0 ? <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Clock className="h-12 w-12 text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No conversation history yet</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Start chatting to see your conversations here
                  </p>
                </div> : savedConversationHistory.map(conversation => <div key={conversation.id} className="border rounded-lg px-5 py-3 hover:shadow-md transition-shadow bg-card">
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
          // Save current conversation to history before starting new
          if (currentConversation.question && currentConversation.answer) {
            saveCurrentConversationToHistory();
          }
          // Generate new conversation ID and reset chat
          setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
          // Start typing animation
          startTypingGreeting();
        }} className="bg-shakespeare-500 hover:bg-shakespeare-600 text-white">
          <Plus className="h-4 w-4 mr-2" />
          New Chat
        </Button>
      </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white scroll-smooth">
        {messages.map(message => <div key={message.id} className={`flex gap-3 ${message.sender === "user" ? "justify-end" : "justify-start"} transition-all duration-200 ease-out`}>
            {message.sender === "ai" && <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>}
            {message.sender === "user" ? <div className={`max-w-md p-3 rounded-lg bg-shakespeare-500 text-primary-foreground`}>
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
              </div> : <div className="flex flex-col max-w-2xl">
                <div className="p-3 bg-muted rounded-lg">
                  <div className="text-sm prose prose-sm max-w-none dark:prose-invert">
                    {message.isStreaming ? <div className="flex items-start gap-2">
                        <div className="flex-1 min-h-[20px]">
                          {message.content ? <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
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
                          </ReactMarkdown> : <div className="text-muted-foreground text-xs">Thinking...</div>}
                        </div>
                        <div className="flex space-x-1 pt-1 flex-shrink-0">
                          <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '0ms'}}></div>
                          <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '150ms'}}></div>
                          <div className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce" style={{animationDelay: '300ms'}}></div>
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
                </div>
                
                {/* Sources - collapsible compact display */}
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
                
                {/* AI Message Actions - positioned underneath the chat bubble */}
                {!message.isStreaming && (
                  <div className="flex gap-2 mt-2">
                    {/* Thumbs up */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleThumbsUp(message.id)}
                      className={`h-8 w-8 p-0 hover:bg-primary/10 ${message.feedback?.liked === true ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary'}`}
                      title="Like this response"
                    >
                      <ThumbsUp className="h-4 w-4" />
                    </Button>
                    
                    {/* Thumbs down */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleThumbsDown(message.id)}
                      className={`h-8 w-8 p-0 hover:bg-destructive/10 ${message.feedback?.liked === false ? 'text-destructive bg-destructive/10' : 'text-muted-foreground hover:text-destructive'}`}
                      title="Dislike this response"
                    >
                      <ThumbsDown className="h-4 w-4" />
                    </Button>
                    
                    {/* Copy message */}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleCopyMessage(message.content)}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10"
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
    </div>;
}
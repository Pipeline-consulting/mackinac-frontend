import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, History, Clock, X, Plus, Paperclip, FileText, Image as ImageIcon, File, Download, ThumbsUp, ThumbsDown, Copy, MoreVertical, Pin, PinOff, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDistanceToNow, isToday, isYesterday, format, differenceInDays } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import type { APISource } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";

// Utility functions for parsing content
const parseReferences = (content: string) => {
  // Simple reference parser - extracts references/citations from content
  const referencePattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  const foundReferences: Array<{
    title: string;
    url: string;
  }> = [];
  let match: RegExpExecArray | null;
  while ((match = referencePattern.exec(content)) !== null) {
    foundReferences.push({
      title: match[1],
      url: match[2]
    });
  }

  // Return content without reference links and references as string
  const cleanContent = content.replace(referencePattern, '$1');
  const references = foundReferences.length > 0 ? foundReferences.map(ref => `${ref.title}: ${ref.url}`).join('\n') : null;
  return {
    content: cleanContent,
    references
  };
};
const parseLegalContent = (content: string): LegalSection[] => {
  // Simple legal content parser - splits content into sections
  const sections = content.split('\n\n').filter(section => section.trim().length > 0);
  return sections.map((section, index) => ({
    type: section.includes('MCL') || section.includes('Michigan Compiled Laws') ? 'legal-section' as const : 'text' as const,
    title: `Section ${index + 1}`,
    content: section.trim()
  }));
};
interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
}
interface LegalSection {
  type: 'text' | 'legal-section' | 'citation' | 'summary';
  title: string;
  content: string;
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
  parsedSections?: LegalSection[];
  // New fields for streaming
  answer?: string;
  streamingAnswer?: string;
  streamingReferences?: string;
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
  const [docId, setDocId] = useState<string | null>(null);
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
    pinned?: boolean;
  }>>([]);

  // Lazy loading state for conversation history
  const [displayedConversations, setDisplayedConversations] = useState(20);

  // Typing animation state

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Feedback state
  const [feedbackDialog, setFeedbackDialog] = useState<{
    open: boolean;
    messageId: string | null;
  }>({
    open: false,
    messageId: null
  });
  const [feedbackText, setFeedbackText] = useState("");
  const {
    toast
  } = useToast();

  // Function to set greeting message (no animation)
  const startTypingGreeting = (customMessage?: string) => {
    const messageId = "ai-greeting";
    const fullMessage = customMessage || "Hello! I'm your AI assistant. Please select a source and ask me anything about Michigan regulations.";

    // Set the message directly without typing animation
    setMessages([{
      id: messageId,
      content: fullMessage,
      sender: "ai",
      timestamp: new Date()
    }]);
  };

  // Load conversation history from Supabase
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (!user?.id) return;
      try {
        // Get conversations from Supabase chat_history table
        const { data: chatHistoryData, error } = await supabase
          .from('chat_history')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false });

        if (error) {
          console.error('Error loading chat history:', error);
          return;
        }

        if (chatHistoryData) {
          const conversations = chatHistoryData.map((conv: any) => {
            const selectedSource = sources.find(s => s.id === selectedSourceId);
            return {
              id: conv.external_conversation_id || conv.id,
              title: conv.title || "New Conversation",
              date: new Date(conv.created_at).toLocaleDateString(),
              sourceTitle: selectedSource?.name || "Unknown Source",
              sourceId: selectedSourceId || '',
              messages: [], // We don't load full messages for history list
              pinned: conv.pinned || false
            };
          });
          
          setConversationHistory(conversations);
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
      if (messages.length > 0) {
        setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
        // Save previous conversation to history if it has meaningful content
        saveConversationToHistory();
        // Reset messages with typing animation
        startTypingGreeting();
      }
    }
  }, [selectedSourceId]);

  // Load conversation from URL parameter and handle pre-filled message
  useEffect(() => {
    const conversationParam = searchParams.get('conversation');
    const messageParam = searchParams.get('message');
    const docIdParam = searchParams.get('doc_id');
    
    if (conversationParam && user?.id && !isLoadingConversation) {
      loadConversationFromAPI(conversationParam);
    }

    // Handle pre-filled message parameter - use it as AI greeting instead of user input
    if (messageParam && sources.length > 0 && !conversationParam) {
      const decodedMessage = decodeURIComponent(messageParam);
      startTypingGreeting(decodedMessage);
    }
    
    // Handle doc_id parameter - could be used for context or filtering
    if (docIdParam) {
      console.log('Document ID from URL:', docIdParam);
      setDocId(docIdParam);
      // You can add specific logic here to handle the document ID
      // For example, filtering sources or setting specific context
    } else {
      setDocId(null);
    }
  }, [searchParams, user?.id, sources]);

  // Function to load conversation from Supabase
  const loadConversationFromAPI = async (conversationId: string) => {
    if (!user?.id) return;
    setIsLoadingConversation(true);
    try {
      // Get conversation metadata from chat_history
      const { data: chatHistory, error: historyError } = await supabase
        .from('chat_history')
        .select('*')
        .eq('user_id', user.id)
        .eq('external_conversation_id', conversationId)
        .single();

      if (historyError) {
        console.error('Error loading chat history:', historyError);
        throw historyError;
      }

      // Get messages from chat_messages
      const { data: messagesData, error: messagesError } = await supabase
        .from('chat_messages')
        .select('*')
        .eq('chat_history_id', chatHistory.id)
        .order('timestamp', { ascending: true });

      if (messagesError) {
        console.error('Error loading messages:', messagesError);
        throw messagesError;
      }

      if (messagesData) {
        // Convert Supabase messages to local Message format
        const convertedMessages: Message[] = messagesData.map((msg: any, index: number) => ({
          id: msg.id,
          content: msg.content,
          sender: msg.sender as "user" | "ai",
          timestamp: new Date(msg.timestamp),
          // Parse references and sections for AI messages
          ...(msg.sender === 'ai' && msg.content ? (() => {
            const { content, references } = parseReferences(msg.content);
            const parsedSections = parseLegalContent(content);
            return {
              content,
              references,
              parsedSections
            };
          })() : {})
        }));
        
        setMessages(convertedMessages);
        setConversationId(conversationId);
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

  // Function to save conversation to Supabase
  const saveConversationToHistory = async () => {
    if (!selectedSourceId || !user?.id || !conversationId) return;

    const selectedSource = sources.find(s => s.id === selectedSourceId);
    if (!selectedSource) return;

    try {
      console.log('Saving conversation to history:', conversationId);
      
      // Get current message count from database
      const { data: existingHistory } = await supabase
        .from('chat_history')
        .select('message_count')
        .eq('user_id', user.id)
        .eq('external_conversation_id', conversationId)
        .single();

      const currentMessageCount = existingHistory?.message_count || 0;
      
      // Upsert the conversation metadata in chat_history
      const { data: chatHistoryData, error: historyError } = await supabase
        .from('chat_history')
        .upsert({
          user_id: user.id,
          external_conversation_id: conversationId,
          title: messages.find(m => m.sender === "user")?.content.slice(0, 50) + "..." || "New Conversation",
          message_count: Math.max(currentMessageCount, messages.length),
          pinned: false
        }, {
          onConflict: 'user_id,external_conversation_id'
        })
        .select()
        .single();

      if (historyError) {
        console.error('Error saving chat history:', historyError);
        return;
      }

      console.log('Conversation saved successfully:', chatHistoryData);

      // Update local state
      const conversation = {
        id: conversationId,
        title: messages.find(m => m.sender === "user")?.content.slice(0, 50) + "..." || "New Conversation",
        date: new Date().toLocaleDateString(),
        sourceTitle: selectedSource.name,
        sourceId: selectedSourceId,
        messages: messages,
        pinned: false
      };
      const updatedHistory = [conversation, ...conversationHistory.filter(c => c.id !== conversationId)];
      setConversationHistory(updatedHistory);
    } catch (error) {
      console.error('Error saving conversation:', error);
      toast({
        title: "Error",
        description: "Failed to save conversation history",
        variant: "destructive",
      });
    }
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

  // Utility function to format conversation time
  const formatConversationTime = (dateString: string) => {
    const date = new Date(dateString);
    const daysDiff = differenceInDays(new Date(), date);
    
    if (daysDiff === 0) {
      const distance = formatDistanceToNow(date, { addSuffix: true });
      // For very recent conversations, show exact distance
      if (distance.includes('less than a minute') || distance.includes('minute')) {
        return distance;
      }
      if (distance.includes('hour')) {
        return distance;
      }
      return 'Today';
    } else if (daysDiff === 1) {
      return 'Yesterday';
    } else if (daysDiff <= 7) {
      return `${daysDiff} days ago`;
    } else {
      return format(date, 'MMM d, yyyy');
    }
  };

  // Function to delete conversation from history
  const deleteConversation = (conversationId: string) => {
    const updatedHistory = conversationHistory.filter(c => c.id !== conversationId);
    setConversationHistory(updatedHistory);
    // Note: We're just removing from local state for now
    // In a full implementation, you might want to call an API to delete the conversation
  };

  // Function to pin/unpin conversation
  const toggleConversationPin = async (conversationId: string) => {
    const conversation = conversationHistory.find(c => c.id === conversationId);
    if (!conversation) return;

    const newPinnedState = !conversation.pinned;
    
    // Update local state immediately for responsive UI
    const updatedHistory = conversationHistory.map(c => 
      c.id === conversationId ? { ...c, pinned: newPinnedState } : c
    );
    setConversationHistory(updatedHistory);

    try {
      const userId = (await supabase.auth.getUser()).data.user?.id;
      if (!userId) throw new Error('User not authenticated');
      
      // Try to upsert in chat_history first (create record if it doesn't exist)
      const { error: chatError, data: chatData } = await supabase
        .from('chat_history')
        .upsert({
          user_id: userId,
          external_conversation_id: conversationId,
          pinned: newPinnedState,
          title: conversation.title || 'Untitled Conversation',
          message_count: conversation.messages?.length || 0
        }, {
          onConflict: 'user_id,external_conversation_id'
        });
      
      if (chatError) {
        console.error('Chat history upsert error:', chatError);
        // If chat_history upsert fails, try agent_conversations
        const { error: agentError, data: agentData } = await supabase
          .from('agent_conversations')
          .upsert({
            user_id: userId,
            external_conversation_id: conversationId,
            pinned: newPinnedState,
            title: conversation.title || 'Untitled Conversation',
            message_count: conversation.messages?.length || 0
          }, {
            onConflict: 'user_id,external_conversation_id'
          });
        
        if (agentError) {
          console.error('Agent conversations upsert error:', agentError);
          throw agentError;
        }
      }
    } catch (error) {
      console.error('Error updating pin status:', error);
      // Revert local state on error
      setConversationHistory(conversationHistory);
      toast({
        title: "Error",
        description: "Failed to update pin status. Please try again.",
        variant: "destructive",
      });
    }
  };

  // Sort conversations: pinned first, then by date
  const sortedConversationHistory = [...conversationHistory].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  // Auto-scroll to bottom when new messages are added - with improved behavior
  useEffect(() => {
    const scrollToBottom = () => {
      if (messagesEndRef.current) {
        const chatContainer = messagesEndRef.current.parentElement;
        if (chatContainer) {
          const isNearBottom = chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < 100;

          // Only auto-scroll if user is near the bottom or if it's a new message
          if (isNearBottom || messages.length === 0 || messages.length > 0 && messages[messages.length - 1].isStreaming) {
            messagesEndRef.current.scrollIntoView({
              behavior: "smooth",
              block: "end"
            });
          }
        }
      }
    };

    // Use requestAnimationFrame for smoother scrolling during streaming
    const timeoutId = setTimeout(() => {
      requestAnimationFrame(scrollToBottom);
    }, 50);
    return () => clearTimeout(timeoutId);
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
  const uploadFilesToSupabase = async (files: File[], convId: string): Promise<FileAttachment[]> => {
    const {
      supabase
    } = await import('../lib/supabase');
    const attachments: FileAttachment[] = [];
    for (const file of files) {
      const fileName = `${user!.id}/${convId}/${Date.now()}_${file.name}`;
      const {
        data,
        error
      } = await supabase.storage.from('chat-attachments').upload(fileName, file);
      if (error) {
        console.error('Upload error:', error);
        continue;
      }
      const {
        data: {
          publicUrl
        }
      } = supabase.storage.from('chat-attachments').getPublicUrl(fileName);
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
    if (!input.trim() && selectedFiles.length === 0 || !selectedSourceId || !user || isLoading) return;
    
    // Create a new conversation ID if one doesn't exist
    const currentConversationId = conversationId || `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    if (!conversationId) {
      setConversationId(currentConversationId);
    }
    
    setUploadingFiles(true);
    let attachments: FileAttachment[] = [];

    // Upload files if any are selected
    if (selectedFiles.length > 0) {
      try {
        attachments = await uploadFilesToSupabase(selectedFiles, currentConversationId);
      } catch (error) {
        console.error('File upload failed:', error);
        setUploadingFiles(false);
        return;
      }
    }
    const messageText = input;
    const userMessage: Message = {
      id: Date.now().toString(),
      content: messageText || (attachments.length > 0 ? `Shared ${attachments.length} file(s)` : ''),
      sender: "user",
      timestamp: new Date(),
      attachments: attachments.length > 0 ? attachments : undefined
    };
    
    console.log('=== CREATING USER MESSAGE ===');
    console.log('Input value:', input);
    console.log('Message text:', messageText);
    console.log('User message content:', userMessage.content);
    
    setMessages(prev => [...prev, userMessage]);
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
    setMessages(prev => [...prev, aiMessage]);

    // Use the new simple chat stream API with fallback to legacy implementation
    try {
      // Try the new simple chat stream API first
      if (api.simpleChatStream) {
        await api.simpleChatStream(
          user.id,
          messageText,
          currentConversationId || undefined,
          selectedSourceId || undefined,
          docId || undefined,
          selectedFiles.length > 0 ? selectedFiles : undefined,
          // onToken
          (data) => {
            console.log('Token received:', data);
            setMessages(prev => prev.map(msg => {
              if (msg.id === aiMessageId) {
                if (data.field === 'answer') {
                  return { ...msg, streamingAnswer: (msg.streamingAnswer || '') + data.content };
                } else if (data.field === 'references') {
                  return { ...msg, streamingReferences: (msg.streamingReferences || '') + data.content };
                }
              }
              return msg;
            }));
          },
          // onStatus
          (message) => {
            console.log('Status:', message);
            // You could show status messages in the UI if needed
          },
          // onFinal
          (data) => {
            console.log('Final data received:', data);
            setMessages(prev => prev.map(msg => {
              if (msg.id === aiMessageId) {
                return { 
                  ...msg, 
                  answer: data.answer,
                  references: data.references,
                  content: data.answer, // Set content to answer for display
                  isStreaming: false 
                };
              }
              return msg;
            }));
          },
          // onCompletion
          async (data) => {
            console.log('=== COMPLETION HANDLER ===');
            console.log('Completion data:', data);
            console.log('User message content:', userMessage.content);
            
            // Save messages to Supabase immediately with the actual content
            if (user?.id && currentConversationId && userMessage.content && data.answer) {
              console.log('✅ Save conditions met, proceeding...');
              
              try {
                // STEP 1: Ensure chat_history exists FIRST
                const conversationTitle = userMessage.content.trim() ? 
                  (userMessage.content.slice(0, 50) + (userMessage.content.length > 50 ? "..." : "")) : 
                  "New Conversation";
                
                console.log('Step 1: Checking for existing chat_history...');
                const { data: existingHistory, error: selectError } = await supabase
                  .from('chat_history')
                  .select('*')
                  .eq('user_id', user.id)
                  .eq('external_conversation_id', currentConversationId)
                  .maybeSingle();

                if (selectError) {
                  console.error('❌ Error selecting chat history:', selectError);
                  throw selectError;
                }

                let chatHistoryId: string;
                
                if (!existingHistory) {
                  console.log('Step 2: Creating new chat_history record...');
                  const { data: newHistory, error: createError } = await supabase
                    .from('chat_history')
                    .insert({
                      user_id: user.id,
                      external_conversation_id: currentConversationId,
                      title: conversationTitle,
                      message_count: 0
                    })
                    .select()
                    .single();

                  if (createError) {
                    console.error('❌ Error creating chat history:', createError);
                    throw createError;
                  }
                  
                  chatHistoryId = newHistory.id;
                  console.log('✅ Created chat_history:', chatHistoryId);
                } else {
                  chatHistoryId = existingHistory.id;
                  console.log('✅ Found existing chat_history:', chatHistoryId);
                  
                  // Update title if it's "undefined..."
                  if (existingHistory.title === "undefined..." || !existingHistory.title) {
                    await supabase
                      .from('chat_history')
                      .update({ title: conversationTitle })
                      .eq('id', chatHistoryId);
                    console.log('✅ Fixed undefined title');
                  }
                }

                // STEP 2: Now save messages with the guaranteed chat_history_id
                console.log('Step 3: Inserting messages into chat_messages...');
                console.log('Saving user message:', userMessage.content);
                console.log('Saving AI message:', data.answer);
                
                const { data: insertedMessages, error: insertError } = await supabase
                  .from('chat_messages')
                  .insert([
                    {
                      chat_history_id: chatHistoryId,
                      content: userMessage.content,
                      sender: 'user',
                      timestamp: userMessage.timestamp.toISOString()
                    },
                    {
                      chat_history_id: chatHistoryId,
                      content: data.answer,
                      sender: 'ai',
                      timestamp: new Date().toISOString()
                    }
                  ])
                  .select();
                
                if (insertError) {
                  console.error('❌ Error inserting messages:', insertError);
                  toast({
                    title: "Error",
                    description: `Failed to save messages: ${insertError.message}`,
                    variant: "destructive",
                  });
                  return;
                }
                
                console.log('✅ Messages inserted successfully:', insertedMessages);

                // STEP 3: Update message count
                console.log('Step 4: Updating message count...');
                const { error: updateError } = await supabase
                  .from('chat_history')
                  .update({
                    message_count: (existingHistory?.message_count || 0) + 2
                  })
                  .eq('id', chatHistoryId);
                
                if (updateError) {
                  console.error('❌ Error updating message count:', updateError);
                } else {
                  console.log('✅ Updated message count');
                }

                toast({
                  title: "Saved",
                  description: "Conversation saved to history",
                });
              } catch (error) {
                console.error('Error saving conversation to Supabase:', error);
                toast({
                  title: "Error",
                  description: `Failed to save conversation: ${error}`,
                  variant: "destructive",
                });
              }
            } else {
              console.warn('Cannot save - missing data:', { 
                userId: user?.id, 
                conversationId: currentConversationId, 
                userContent: userMessage.content,
                aiAnswer: data.answer 
              });
            }
            
            setIsLoading(false);
          },
          // onError
          (error) => {
            console.error('Streaming error:', error);
            setMessages(prev => prev.map(msg => 
              msg.id === aiMessageId
                ? { 
                    ...msg, 
                    content: error || 'An error occurred while processing your message.', 
                    isStreaming: false 
                  }
                : msg
            ));
            setIsLoading(false);
          }
        );
      } else {
        // Fallback to legacy implementation
        const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';
        const response = await fetch(`${API_BASE_URL}/chat-stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            user_id: user.id,
            query: messageText,
            conversation_id: currentConversationId || undefined,
            source_id: selectedSourceId || undefined
          })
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
          const {
            done,
            value
          } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, {
            stream: true
          });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          for (const line of lines) {
            if (line.trim() === '') continue;
            if (line.startsWith('event: ')) {
              continue; // We'll handle based on data
            }
            if (line.startsWith('data: ')) {
              try {
                const data = JSON.parse(line.slice(6));
                console.log('SSE data:', data);
                if (data.type === 'metadata' && data.conversation_id) {
                  setConversationId(data.conversation_id);
                } else if (data.type === 'content' || data.content) {
                  // Update the streaming message with new content
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    content: msg.content + data.content
                  } : msg));
                } else if (data.sources) {
                  // Add sources to the message
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    sources: data.sources
                  } : msg));
                } else if (data.type === 'done' || data.total_chunks) {
                  // Capture the final AI content before updating state
                  let finalAiContent = '';
                  
                  // Mark streaming as complete and parse references and sections
                  setMessages(prev => {
                    const updatedMessages = prev.map(msg => {
                      if (msg.id === aiMessageId) {
                        const {
                          content,
                          references
                        } = parseReferences(msg.content);
                        const parsedSections = parseLegalContent(content);
                        finalAiContent = content; // Capture the content
                        return {
                          ...msg,
                          content,
                          references,
                          parsedSections,
                          isStreaming: false
                        };
                      }
                      return msg;
                    });
                    
                    // Save to Supabase after capturing content
                    if (user?.id && currentConversationId && finalAiContent && userMessage.content) {
                      console.log('=== FALLBACK: SAVE CONDITIONS MET ===');
                      
                      (async () => {
                        try {
                          // STEP 1: Ensure chat_history exists FIRST
                          const conversationTitle = userMessage.content.trim() ? 
                            (userMessage.content.slice(0, 50) + (userMessage.content.length > 50 ? "..." : "")) : 
                            "New Conversation";
                          
                          console.log('Fallback Step 1: Checking for existing chat_history...');
                          const { data: existingHistory, error: selectError } = await supabase
                            .from('chat_history')
                            .select('*')
                            .eq('user_id', user.id)
                            .eq('external_conversation_id', currentConversationId)
                            .maybeSingle();

                          if (selectError) {
                            console.error('Fallback: Error selecting chat history:', selectError);
                            throw selectError;
                          }

                          let chatHistoryId: string;
                          
                          if (!existingHistory) {
                            console.log('Fallback Step 2: Creating new chat_history record...');
                            const { data: newHistory, error: createError } = await supabase
                              .from('chat_history')
                              .insert({
                                user_id: user.id,
                                external_conversation_id: currentConversationId,
                                title: conversationTitle,
                                message_count: 0
                              })
                              .select()
                              .single();

                            if (createError) {
                              console.error('Fallback: Error creating chat history:', createError);
                              throw createError;
                            }
                            
                            chatHistoryId = newHistory.id;
                            console.log('✅ Fallback: Created chat_history:', chatHistoryId);
                          } else {
                            chatHistoryId = existingHistory.id;
                            console.log('✅ Fallback: Found existing chat_history:', chatHistoryId);
                            
                            // Update title if it's "undefined..."
                            if (existingHistory.title === "undefined..." || !existingHistory.title) {
                              await supabase
                                .from('chat_history')
                                .update({ title: conversationTitle })
                                .eq('id', chatHistoryId);
                              console.log('✅ Fallback: Fixed undefined title');
                            }
                          }

                          // STEP 2: Now save messages
                          console.log('Fallback Step 3: Inserting messages...');
                          const { data: insertedMessages, error: insertError } = await supabase
                            .from('chat_messages')
                            .insert([
                              {
                                chat_history_id: chatHistoryId,
                                content: userMessage.content,
                                sender: 'user',
                                timestamp: userMessage.timestamp.toISOString()
                              },
                              {
                                chat_history_id: chatHistoryId,
                                content: finalAiContent,
                                sender: 'ai',
                                timestamp: new Date().toISOString()
                              }
                            ])
                            .select();
                          
                          if (insertError) {
                            console.error('❌ Fallback: Error inserting messages:', insertError);
                            toast({
                              title: "Error",
                              description: `Failed to save messages: ${insertError.message}`,
                              variant: "destructive",
                            });
                            return;
                          }
                          
                          console.log('✅ Fallback: Messages inserted:', insertedMessages);

                          // STEP 3: Update message count
                          console.log('Fallback Step 4: Updating message count...');
                          await supabase
                            .from('chat_history')
                            .update({
                              message_count: (existingHistory?.message_count || 0) + 2
                            })
                            .eq('id', chatHistoryId);
                          
                          console.log('✅ Fallback: Updated message count');

                          toast({
                            title: "Saved",
                            description: "Conversation saved to history",
                          });
                        } catch (error) {
                          console.error('❌ Fallback: Error saving to Supabase:', error);
                          toast({
                            title: "Error",
                            description: "Failed to save conversation",
                            variant: "destructive",
                          });
                        }
                      })();
                    } else {
                      console.log('=== FALLBACK: SAVE CONDITIONS NOT MET ===');
                      console.log('User ID:', user?.id);
                      console.log('Conversation ID:', currentConversationId);
                      console.log('User message content:', userMessage.content);
                      console.log('AI content:', finalAiContent);
                    }
                    
                    return updatedMessages;
                  });
                  
                  setIsLoading(false);
                } else if (data.type === 'error' || data.error) {
                  // Handle error
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    content: data.error || 'An error occurred while processing your message.',
                    isStreaming: false
                  } : msg));
                  setIsLoading(false);
                }
              } catch (parseError) {
                console.error('Error parsing SSE data:', parseError);
              }
            }
          }
        }
      }
    } catch (error) {
      console.error('Streaming error:', error);
      setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
        ...msg,
        content: 'Sorry, I encountered an error while processing your message. Please try again.',
        isStreaming: false
      } : msg));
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
        ? { ...msg, feedback: { ...msg.feedback, liked: true } }
        : msg
    ));
    setFeedbackDialog({ open: true, messageId });
  };
  const handleThumbsDown = (messageId: string) => {
    setMessages(prev => prev.map(msg => 
      msg.id === messageId 
        ? { ...msg, feedback: { ...msg.feedback, liked: false } }
        : msg
    ));
    setFeedbackDialog({ open: true, messageId });
  };
  const handleFeedbackSubmit = async () => {
    if (!feedbackDialog.messageId || !user?.id) return;
    
    const message = messages.find(m => m.id === feedbackDialog.messageId);
    if (!message) return;

    // Find the corresponding user message
    const messageIndex = messages.findIndex(m => m.id === feedbackDialog.messageId);
    const userMessage = messages[messageIndex - 1]; // User message should be before AI message

    if (!userMessage || userMessage.sender !== "user") return;

    try {
      const { error } = await supabase.from("message_feedback").insert({
        user_id: user.id,
        conversation_id: conversationId,
        user_message: userMessage.content,
        agent_response: message.content,
        feedback_type: message.feedback?.liked === true ? "positive" : "negative",
        feedback_text: feedbackText.trim() || null,
      });

      if (error) throw error;

      // Update local state with feedback text
      if (feedbackText.trim()) {
        setMessages(prev => prev.map(msg => 
          msg.id === feedbackDialog.messageId 
            ? { ...msg, feedback: { ...msg.feedback, feedbackText: feedbackText.trim() } }
            : msg
        ));
      }

      toast({
        title: "Feedback submitted",
        description: "Thank you for your feedback!",
      });
      
      setFeedbackDialog({ open: false, messageId: null });
      setFeedbackText("");
    } catch (error) {
      console.error("Error submitting feedback:", error);
      toast({
        title: "Error",
        description: "Failed to submit feedback. Please try again.",
        variant: "destructive",
      });
    }
  };
  const handleCopyMessage = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast({
        title: "Copied to clipboard",
        description: "Message content has been copied."
      });
    } catch (error) {
      toast({
        title: "Copy failed",
        description: "Unable to copy to clipboard.",
        variant: "destructive"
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
        
        {/* Document context indicator */}
        {docId && (
          <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg">
            <FileText className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-sm text-blue-800 dark:text-blue-200">
              Document: {docId}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => {
            // Generate new conversation ID and reset chat
            setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
            // Start typing animation
            startTypingGreeting();
          }} className="bg-shakespeare-500 hover:bg-shakespeare-600 text-white">
            <Plus className="h-4 w-4 mr-2" />
            New Chat
          </Button>
          
          <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="sm" className="hover:bg-mine-shaft-200 dark:hover:bg-mine-shaft-800 hover:text-foreground">
                <History className="h-4 w-4 mr-2" />
                History
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[400px] sm:w-[500px] overflow-hidden flex flex-col">
              <SheetHeader>
                <SheetTitle>Conversation History</SheetTitle>
                <SheetDescription>
                  View and resume your previous conversations
                </SheetDescription>
              </SheetHeader>
              
              <ScrollArea className="mt-6 flex-1">
                <div className="space-y-4 pr-4">
                {isLoadingConversation && <div className="flex items-center justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin" />
                    <span className="ml-2 text-sm text-muted-foreground">Loading conversation...</span>
                  </div>}
                
                 {conversationHistory.length === 0 ? <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Clock className="h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No conversation history yet</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Start chatting to see your conversations here
                    </p>
                  </div> : sortedConversationHistory.slice(0, displayedConversations).map(conversation => <div key={conversation.id} className={`p-3 transition-colors rounded-lg border border-transparent ${conversation.pinned ? 'bg-yellow-50 hover:bg-yellow-200' : 'hover:bg-muted/50 hover:border-muted'}`}>
                      <div className="flex items-center justify-between">
                        <div className="flex-1 min-w-0 cursor-pointer" onClick={() => loadConversation(conversation)}>
                          <h3 className="font-medium text-sm truncate mb-1">
                            {conversation.title}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {formatConversationTime(conversation.date)}
                          </p>
                        </div>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="p-2 rounded-full hover:bg-muted text-muted-foreground transition-colors" onClick={e => e.stopPropagation()} aria-label="Conversation options">
                              <MoreVertical className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48">
                            <DropdownMenuItem onClick={(e) => {
                              e.stopPropagation();
                              toggleConversationPin(conversation.id);
                            }}>
                              {conversation.pinned ? (
                                <>
                                  <PinOff className="h-4 w-4 mr-2" />
                                  Unpin from top
                                </>
                              ) : (
                                <>
                                  <Pin className="h-4 w-4 mr-2" />
                                  Pin to top
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={(e) => {
                              e.stopPropagation();
                              deleteConversation(conversation.id);
                            }}>
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete conversation
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>)}
                    
                {sortedConversationHistory.length > displayedConversations && <div className="flex justify-center py-4">
                    <Button variant="outline" size="sm" onClick={() => setDisplayedConversations(prev => Math.min(prev + 20, sortedConversationHistory.length))} className="text-xs">
                      Load More ({sortedConversationHistory.length - displayedConversations} remaining)
                    </Button>
                   </div>}
                </div>
              </ScrollArea>
            </SheetContent>
          </Sheet>
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-white scroll-smooth">
        {messages.map(message => <div key={message.id} className={`flex gap-3 ${message.sender === "user" ? "justify-end" : "justify-start"} transition-all duration-200 ease-out`}>
            {message.sender === "ai" && <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                <Bot className="h-4 w-4 text-primary-foreground" />
              </div>}
            {message.sender === "user" ? <div className={`max-w-md p-3 rounded-lg bg-shakespeare-500 text-primary-foreground`}>
                {message.content && <p className="text-sm">{message.content}</p>}
                {message.attachments && message.attachments.length > 0 && <div className={`space-y-2 ${message.content ? 'mt-2' : ''}`}>
                    {message.attachments.map(attachment => {
              const FileIcon = getFileIcon(attachment.type);
              return <div key={attachment.id} className="flex items-center gap-2 p-2 bg-primary-foreground/10 rounded border border-primary-foreground/20">
                          <FileIcon className="h-4 w-4 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium truncate">{attachment.name}</p>
                            <p className="text-xs text-primary-foreground/70">{formatFileSize(attachment.size)}</p>
                          </div>
                          <a href={attachment.url} target="_blank" rel="noopener noreferrer" className="p-1 hover:bg-primary-foreground/10 rounded">
                            <Download className="h-3 w-3" />
                          </a>
                        </div>;
            })}
                  </div>}
              </div> : <div className="flex flex-col max-w-2xl">
                <div className="p-3 bg-muted rounded-lg">
                  <div className="text-sm prose prose-sm max-w-none dark:prose-invert">
                    {message.isStreaming ? <div className="flex items-start gap-2">
                        <div className="flex-1 min-h-[20px]">
                          {(message.streamingAnswer || message.content) ? <div>
                            {/* Show streaming answer */}
                            {message.streamingAnswer && <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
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
                              {message.streamingAnswer}
                            </ReactMarkdown>}
                            
                            {/* Show streaming references */}
                            {message.streamingReferences && (
                              <div className="mt-2 p-2 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded">
                                <div className="text-xs font-semibold text-amber-900 dark:text-amber-100 mb-1">
                                  References:
                                </div>
                                <div 
                                  className="text-xs text-amber-800 dark:text-amber-200 prose prose-sm max-w-none"
                                  dangerouslySetInnerHTML={{ __html: message.streamingReferences }}
                                />
                              </div>
                            )}
                          </div> : <div className="text-muted-foreground text-xs">Thinking...</div>}
                        </div>
                        <div className="flex space-x-1 pt-1 flex-shrink-0">
                          <div className="w-1.5 h-1.5 bg-shakespeare-400 rounded-full animate-bounce" style={{
                    animationDelay: '0ms'
                  }}></div>
                          <div className="w-1.5 h-1.5 bg-shakespeare-400 rounded-full animate-bounce" style={{
                    animationDelay: '150ms'
                  }}></div>
                          <div className="w-1.5 h-1.5 bg-shakespeare-400 rounded-full animate-bounce" style={{
                    animationDelay: '300ms'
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
                </div>
                
                {/* Legal References - highlighted display */}
                {message.references && <Card className="mt-2 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800">
                    <div className="flex items-start gap-2">
                      <div className="flex-shrink-0 mt-0.5">
                        <div className="w-5 h-5 bg-amber-100 dark:bg-amber-800 rounded-full flex items-center justify-center">
                          <span className="text-xs font-bold text-amber-800 dark:text-amber-200">⚖</span>
                        </div>
                      </div>
                      <div className="flex-1">
                        <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-100 mb-1">
                          Legal References
                        </h4>
                        <div 
                          className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed prose prose-sm max-w-none"
                          dangerouslySetInnerHTML={{ __html: message.references }}
                        />
                      </div>
                    </div>
                  </Card>}
                
                {/* Sources - collapsible compact display */}
                {message.sources && message.sources.length > 0 && <details className="mt-2 group">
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
                      {message.sources.map((source: any, index: number) => <div key={index} className="text-xs p-2 bg-gray-50 dark:bg-gray-800/50 rounded border-l-2 border-blue-400">
                          <div className="font-medium text-gray-900 dark:text-gray-100">
                            {index + 1}. {source.title || 'Untitled'}
                          </div>
                          {source.score && <div className="text-gray-500 dark:text-gray-400 text-[10px] mt-0.5">
                              Relevance: {(source.score * 100).toFixed(1)}%
                            </div>}
                          {source.content && <div className="text-gray-600 dark:text-gray-300 mt-1 text-[11px] leading-tight">
                              {source.content.slice(0, 150)}...
                            </div>}
                        </div>)}
                    </div>
                  </details>}
                
                {/* AI Message Actions - positioned underneath the chat bubble */}
                {!message.isStreaming && <div className="flex gap-2 mt-2">
                    {/* Thumbs up */}
                    <Button variant="ghost" size="sm" onClick={() => handleThumbsUp(message.id)} className={`h-8 w-8 p-0 hover:bg-primary/10 ${message.feedback?.liked === true ? 'text-primary bg-primary/10' : 'text-muted-foreground hover:text-primary'}`} title="Like this response">
                      <ThumbsUp className="h-4 w-4" />
                    </Button>
                    
                    {/* Thumbs down */}
                    <Button variant="ghost" size="sm" onClick={() => handleThumbsDown(message.id)} className={`h-8 w-8 p-0 hover:bg-destructive/10 ${message.feedback?.liked === false ? 'text-destructive bg-destructive/10' : 'text-muted-foreground hover:text-destructive'}`} title="Dislike this response">
                      <ThumbsDown className="h-4 w-4" />
                    </Button>
                    
                    {/* Copy message */}
                    <Button variant="ghost" size="sm" onClick={() => handleCopyMessage(message.content)} className="h-8 w-8 p-0 text-muted-foreground hover:text-primary hover:bg-primary/10" title="Copy message">
                      <Copy className="h-4 w-4" />
                    </Button>
                  </div>}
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

      <div className="p-4 bg-white shadow-lg rounded-lg">
        {/* File Preview Area */}
        {selectedFiles.length > 0 && <div className="mb-3 p-3 bg-muted rounded-lg">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-muted-foreground">
                {selectedFiles.length} file(s) selected
              </span>
            </div>
            <div className="space-y-2">
              {selectedFiles.map((file, index) => {
            const FileIcon = getFileIcon(file.type);
            return <div key={index} className="flex items-center gap-2 p-2 bg-background rounded border">
                    <FileIcon className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{file.name}</p>
                      <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => removeFile(index)} className="h-6 w-6 p-0 hover:bg-destructive hover:text-destructive-foreground">
                      <X className="h-3 w-3" />
                    </Button>
                  </div>;
          })}
            </div>
          </div>}

        {/* Integrated Input Field */}
        <div className="relative flex items-center bg-white border border-input rounded-md focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
          <Button 
            variant="ghost" 
            size="sm" 
            onClick={() => fileInputRef.current?.click()} 
            disabled={isLoading || uploadingFiles} 
            className="absolute left-2 z-10 h-8 w-8 p-0 hover:bg-accent"
          >
            <Paperclip className="h-4 w-4" />
          </Button>
          
          <Input 
            value={input} 
            onChange={e => setInput(e.target.value)} 
            onKeyDown={handleKeyPress} 
            placeholder={!selectedSourceId ? "Please select a source first..." : "Type your message..."} 
            className="flex-1 border-0 bg-transparent pl-12 pr-12 focus-visible:ring-0 focus-visible:ring-offset-0" 
            disabled={!selectedSourceId || uploadingFiles} 
          />
          
          <Button 
            onClick={handleSendMessage} 
            disabled={isLoading || uploadingFiles || !input.trim() && selectedFiles.length === 0 || !selectedSourceId} 
            size="sm" 
            className="absolute right-2 z-10 h-8 w-8 p-0"
          >
            {isLoading || uploadingFiles ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>

        {/* Hidden File Input */}
        <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*,.pdf,.doc,.docx,.txt" />
      </div>

      {/* Feedback Dialog */}
      <Dialog open={feedbackDialog.open} onOpenChange={open => setFeedbackDialog({
      open,
      messageId: feedbackDialog.messageId
    })}>
        <DialogContent className="sm:max-w-[525px]">
          <DialogHeader>
            <DialogTitle>Provide Feedback</DialogTitle>
            <DialogDescription>
              Help us improve by telling us what should have happened instead.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <Textarea placeholder="Please describe what you expected or what could be improved..." value={feedbackText} onChange={e => setFeedbackText(e.target.value)} className="min-h-[120px] resize-none" />
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => {
            setFeedbackDialog({
              open: false,
              messageId: null
            });
            setFeedbackText("");
          }}>
              Cancel
            </Button>
            <Button onClick={handleFeedbackSubmit} disabled={!feedbackText.trim()}>
              Submit Feedback
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
}
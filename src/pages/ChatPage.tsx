import { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, X, Plus, Paperclip, FileText, Image as ImageIcon, File, Download, ThumbsUp, ThumbsDown, Copy, RefreshCw, MoreVertical, Pin, PinOff, Trash2, ExternalLink, ChevronDown, ChevronLeft, ChevronRight, Globe } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDistanceToNow, isToday, isYesterday, format, differenceInDays } from "date-fns";
import { formatConversationTime as formatConversationTimeUtil } from "@/utils/dateUtils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../contexts/AuthContext";
import { useStarredConversations } from "../contexts/StarredConversationsContext";
import { api } from "../lib/api";
import type { APISource, PromptTemplate } from "../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { DocumentContextBanner } from "@/components/DocumentContextBanner";
import { useDocument } from "@/hooks/useDocument";
import { normalizeInternalLinks, normalizeLinksInHTML } from "@/utils/linkTransform";
import { ChatWelcomeScreen } from "@/components/chat/ChatWelcomeScreen";
import { useProfile } from "@/hooks/useProfile";
import { ConversationHistoryPanel } from "@/components/chat/ConversationHistoryPanel";
import { useDocumentTabs, type DocumentTab } from "@/components/feed/useDocumentTabs";
import { DocumentTabs } from "@/components/feed/DocumentTabs";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { cn } from "@/lib/utils";
import { TextSelectionTooltip } from "@/components/highlights/TextSelectionTooltip";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { useHighlights } from "@/contexts/HighlightsContext";
import { ChatHighlightedContent } from "@/components/highlights/ChatHighlightedContent";
import { StreamingTimer } from "@/components/chat/StreamingTimer";
import { ThinkingGridLoader } from "@/components/chat/ThinkingGridLoader";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";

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

  // Return content without reference links and references as HTML
  const cleanContent = content.replace(referencePattern, '$1');
  const references = foundReferences.length > 0 ? foundReferences.map(ref => `<a href="${ref.url}" target="_blank" rel="noopener noreferrer">${ref.title}</a>`).join('<br>') : null;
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
  previewUrl?: string;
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
  // Version control fields
  versions?: Array<{
    id: string;
    content: string;
    answer?: string;
    references?: string | null;
    sources?: any[];
    timestamp: Date;
  }>;
  currentVersionIndex?: number;

  /** Client-only: time from request until first streamed answer token (ms). */
  timeToFirstTokenMs?: number;
  /** Client-only: when we started waiting for stream (ms since epoch). */
  streamStartMs?: number;
}

const AVAILABLE_CHAT_MODELS = (import.meta.env.VITE_CHAT_MODELS || "openai/gpt-4.1")
  .split(",")
  .map((model) => model.trim())
  .filter((model) => model.length > 0);

interface ChatPageSnapshot {
  messages: Message[];
  conversationId: string;
  conversationTitle: string;
  openTabs: DocumentTab[];
  activeTabId: string | null;
}

const CHAT_PAGE_SNAPSHOT_KEY = "chatPageSnapshot";

const deserializeSnapshotMessage = (rawMessage: unknown): Message | null => {
  if (!rawMessage || typeof rawMessage !== "object") return null;

  const candidate = rawMessage as Partial<Message> & {
    sender?: string;
    timestamp?: string | Date;
    versions?: Array<{
      id: string;
      content: string;
      answer?: string;
      references?: string | null;
      sources?: any[];
      timestamp: string | Date;
    }>;
  };

  if (
    typeof candidate.id !== "string" ||
    typeof candidate.content !== "string" ||
    (candidate.sender !== "user" && candidate.sender !== "ai")
  ) {
    return null;
  }

  const timestamp = new Date(candidate.timestamp ?? Date.now());
  if (Number.isNaN(timestamp.getTime())) {
    return null;
  }

  const versions = Array.isArray(candidate.versions)
    ? candidate.versions
        .map((version) => {
          const versionTimestamp = new Date(version.timestamp ?? Date.now());
          if (
            typeof version.id !== "string" ||
            typeof version.content !== "string" ||
            Number.isNaN(versionTimestamp.getTime())
          ) {
            return null;
          }
          return {
            ...version,
            timestamp: versionTimestamp,
          };
        })
        .filter((version): version is NonNullable<typeof version> => version !== null)
    : undefined;

  return {
    ...candidate,
    sender: candidate.sender,
    timestamp,
    versions,
  } as Message;
};

const deserializeSnapshotTabs = (rawTabs: unknown): DocumentTab[] => {
  if (!Array.isArray(rawTabs)) return [];
  return rawTabs.filter(
    (tab): tab is DocumentTab =>
      !!tab &&
      typeof tab === "object" &&
      typeof (tab as DocumentTab).id === "string" &&
      typeof (tab as DocumentTab).title === "string" &&
      typeof (tab as DocumentTab).regulationId === "string"
  );
};

export default function ChatPage() {
  const {
    user
  } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const { toggleStar, isStarred } = useStarredConversations();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isLoadingConversationHistory, setIsLoadingConversationHistory] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [docSectionNumber, setDocSectionNumber] = useState<string | null>(null);
  const [showDocBanner, setShowDocBanner] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<HTMLTextAreaElement>(null);
  const [showScrollButton, setShowScrollButton] = useState(false);
  // Track whether we've scrolled to position the current streaming AI message
  const hasScrolledToCurrentMessageRef = useRef<string | null>(null);
  const chatScrollTopRef = useRef(0);

  // Fetch document data when docId is present
  const { data: documentData } = useDocument(docId || undefined);

  // Store active conversation in sessionStorage for persistence across navigation
  useEffect(() => {
    if (conversationId && conversationId !== '') {
      sessionStorage.setItem('activeConversationId', conversationId);
    }
  }, [conversationId]);

  // Conversation history state
  const [conversationHistory, setConversationHistory] = useState<Array<{
    id: string;
    title: string;
    date: string;
    templateName?: string;
    messages: Message[];
    pinned?: boolean;
    external_conversation_id?: string;
  }>>([]);

  // Typing animation state

  // Typing animation state

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [conversationFiles, setConversationFiles] = useState<FileAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Web search toggle state
  const [webSearchEnabled, setWebSearchEnabled] = useState(false);
  const [selectedChatModel, setSelectedChatModel] = useState<string>(
    AVAILABLE_CHAT_MODELS[0] || "openai/gpt-4.1"
  );

  // Text selection highlighting state
  const [selectedText, setSelectedText] = useState("");
  const [selectionPosition, setSelectionPosition] = useState<{ x: number; y: number } | null>(null);
  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  const [highlightMessageId, setHighlightMessageId] = useState<string | null>(null);
  // Stable payload states for the drawer (prevents race condition)
  const [textToHighlight, setTextToHighlight] = useState("");
  const [messageIdToHighlight, setMessageIdToHighlight] = useState<string | null>(null);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const { highlights, getHighlightsForConversation } = useHighlights();
  // Focus chat input when loading completes (for active chat view)
  useEffect(() => {
    if (!isLoadingTemplates && !uploadingFiles && chatInputRef.current && messages.length > 0) {
      chatInputRef.current.focus();
    }
  }, [isLoadingTemplates, uploadingFiles, messages.length]);

  // Conversation title state
  const [conversationTitle, setConversationTitle] = useState("New conversation");

  // Chat history drawer state
  const [isHistoryPanelOpen, setIsHistoryPanelOpen] = useState(false);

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
  
  // Document tabs for side panel
  const { openTabs, activeTabId, openTab, closeTab, setActiveTab } = useDocumentTabs();
  const isDocumentPanelOpen = openTabs.length > 0;
  const hasHydratedSnapshotRef = useRef(false);
  const isRestoringSnapshotRef = useRef(false);
  const snapshotStorageKey = user?.id
    ? `${CHAT_PAGE_SNAPSHOT_KEY}:${user.id}`
    : CHAT_PAGE_SNAPSHOT_KEY;

  useEffect(() => {
    if (!user?.id || hasHydratedSnapshotRef.current) return;

    const conversationParam = searchParams.get("conversation");
    const activeConversationId = sessionStorage.getItem("activeConversationId");

    // Respect explicit "New Chat" by not restoring stale snapshots when there is no active conversation.
    if (!conversationParam && !activeConversationId) {
      sessionStorage.removeItem(snapshotStorageKey);
      hasHydratedSnapshotRef.current = true;
      return;
    }

    const rawSnapshot = sessionStorage.getItem(snapshotStorageKey);
    if (!rawSnapshot) {
      hasHydratedSnapshotRef.current = true;
      return;
    }

    try {
      const parsedSnapshot = JSON.parse(rawSnapshot) as Partial<ChatPageSnapshot>;
      const parsedConversationId =
        typeof parsedSnapshot.conversationId === "string" ? parsedSnapshot.conversationId : "";

      // URL-selected conversations should win over unrelated snapshot data.
      if (conversationParam && parsedConversationId && parsedConversationId !== conversationParam) {
        hasHydratedSnapshotRef.current = true;
        return;
      }

      const parsedMessages = Array.isArray(parsedSnapshot.messages)
        ? parsedSnapshot.messages
            .map((message) => deserializeSnapshotMessage(message))
            .filter((message): message is Message => message !== null)
        : [];
      const parsedTabs = deserializeSnapshotTabs(parsedSnapshot.openTabs);

      isRestoringSnapshotRef.current = true;

      if (parsedMessages.length > 0) {
        setMessages(parsedMessages);
      }
      if (parsedConversationId) {
        setConversationId(parsedConversationId);
      }
      if (typeof parsedSnapshot.conversationTitle === "string" && parsedSnapshot.conversationTitle.trim()) {
        setConversationTitle(parsedSnapshot.conversationTitle);
      }
      if (parsedTabs.length > 0) {
        parsedTabs.forEach((tab) => openTab(tab));
      }
      if (
        typeof parsedSnapshot.activeTabId === "string" &&
        parsedTabs.some((tab) => tab.id === parsedSnapshot.activeTabId)
      ) {
        setActiveTab(parsedSnapshot.activeTabId);
      }
    } catch (error) {
      console.warn("[ChatPage] Failed to restore chat snapshot:", error);
      sessionStorage.removeItem(snapshotStorageKey);
    } finally {
      hasHydratedSnapshotRef.current = true;
      setTimeout(() => {
        isRestoringSnapshotRef.current = false;
      }, 0);
    }
  }, [user?.id, searchParams, openTab, setActiveTab, snapshotStorageKey]);

  useEffect(() => {
    const isForcedNewChat =
      searchParams.get("new") === "1" || sessionStorage.getItem("forceNewChat") === "1";
    if (!isForcedNewChat) return;

    setMessages([]);
    setInput("");
    setConversationId("");
    setConversationTitle("New conversation");
    setSelectedFiles([]);
    setConversationFiles([]);
    setDocId(null);
    setDocSectionNumber(null);
    setShowDocBanner(true);
    setIsLoading(false);
    setIsLoadingConversation(false);
    setWebSearchEnabled(false);

    openTabs.forEach((tab) => closeTab(tab.id));

    sessionStorage.removeItem("forceNewChat");
    sessionStorage.removeItem("activeConversationId");
    sessionStorage.removeItem(snapshotStorageKey);

    navigate("/chat", { replace: true });
  }, [searchParams, openTabs, closeTab, navigate, snapshotStorageKey]);

  useEffect(() => {
    if (!user?.id) return;
    if (!hasHydratedSnapshotRef.current || isRestoringSnapshotRef.current) return;

    const snapshot: ChatPageSnapshot = {
      messages,
      conversationId,
      conversationTitle,
      openTabs,
      activeTabId,
    };

    try {
      sessionStorage.setItem(snapshotStorageKey, JSON.stringify(snapshot));
    } catch (error) {
      console.warn("[ChatPage] Failed to persist chat snapshot:", error);
    }
  }, [user?.id, messages, conversationId, conversationTitle, openTabs, activeTabId, snapshotStorageKey]);
  
  // Helper to extract document ID from internal URLs
  const extractDocIdFromUrl = (url: string): { docId: string; title: string } | null => {
    try {
      const urlObj = new URL(url, window.location.origin);
      // Handle /library?doc_id=xxx
      const docIdParam = urlObj.searchParams.get('doc_id');
      if (docIdParam) return { docId: docIdParam, title: docIdParam };
      // Handle /regulation/xxx or /document/xxx patterns
      const match = url.match(/\/(regulation|document)\/([^/?]+)/);
      if (match) return { docId: match[2], title: match[2] };
    } catch (e) {
      // Ignore parse errors
    }
    return null;
  };

  // Scroll handling
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, []);

  const toggleHistoryPanel = () => {
    setIsHistoryPanelOpen((prev) => !prev);
  };

  // Handle text selection in AI messages for highlighting
  const handleTextSelection = useCallback((e: React.MouseEvent, messageId: string) => {
    // Small delay to let the selection finalize
    setTimeout(() => {
      const selection = window.getSelection();
      const text = selection?.toString().trim();
      
      if (text && text.length > 0) {
        const range = selection?.getRangeAt(0);
        if (range) {
          const rect = range.getBoundingClientRect();
          setSelectedText(text);
          setHighlightMessageId(messageId);
          setSelectionPosition({
            x: rect.left + rect.width / 2,
            y: rect.top - 10, // Position above the selection
          });
        }
      }
    }, 10);
  }, []);

  const handleDismissTooltip = useCallback(() => {
    setSelectionPosition(null);
    setSelectedText("");
    setHighlightMessageId(null);
    window.getSelection()?.removeAllRanges();
  }, []);

  const handleOpenHighlightDrawer = useCallback(() => {
    // Snapshot the selection into stable states BEFORE anything clears
    setTextToHighlight(selectedText);
    setMessageIdToHighlight(highlightMessageId);
    // Hide tooltip and open drawer
    setSelectionPosition(null);
    setIsHighlightDrawerOpen(true);
    // Clear transient tooltip states (drawer uses the snapshot)
    setSelectedText("");
    setHighlightMessageId(null);
    window.getSelection()?.removeAllRanges();
  }, [selectedText, highlightMessageId]);

  const handleScroll = useCallback(() => {
    if (chatContainerRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
      const isNearBottom = scrollHeight - scrollTop - clientHeight < 100;
      setShowScrollButton(!isNearBottom);
    }
  }, []);

  const captureChatScrollPosition = useCallback(() => {
    if (chatContainerRef.current) {
      chatScrollTopRef.current = chatContainerRef.current.scrollTop;
    }
  }, []);

  const openDocumentTab = useCallback((tab: DocumentTab) => {
    captureChatScrollPosition();
    openTab(tab);
  }, [captureChatScrollPosition, openTab]);

  const closeDocumentTab = useCallback((tabId: string) => {
    captureChatScrollPosition();
    closeTab(tabId);
  }, [captureChatScrollPosition, closeTab]);

  useLayoutEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;

    container.scrollTop = chatScrollTopRef.current;
  }, [isDocumentPanelOpen]);

  // Attach scroll listener
  useEffect(() => {
    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      return () => container.removeEventListener('scroll', handleScroll);
    }
  }, [handleScroll]);

  // Determine if we should show the welcome screen
  // Don't show welcome screen when loading a conversation from URL parameter
  const conversationParam = searchParams.get('conversation');
  const showWelcomeScreen = messages.length === 0 && !conversationParam && !isLoadingConversation;

  // Function to set greeting message (no animation) - used after template changes
  const startTypingGreeting = (customMessage?: string) => {
    // Clear messages to show welcome screen
    setMessages([]);
  };

  // Handle suggestion chip click - sets input and sends immediately
  const handleSuggestionClick = (suggestion: string) => {
    setInput(suggestion);
  };
  
  // Effect to auto-send when input is set from suggestion
  const pendingSuggestionRef = useRef<string | null>(null);
  
  useEffect(() => {
    if (pendingSuggestionRef.current && input === pendingSuggestionRef.current && !isLoading) {
      pendingSuggestionRef.current = null;
      handleSendMessage();
    }
  }, [input]);
  
  // Updated suggestion click that triggers the send
  const triggerSuggestionSend = (suggestion: string) => {
    pendingSuggestionRef.current = suggestion;
    setInput(suggestion);
  };

  // Load conversation history from API
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (!user?.id) {
        setIsLoadingConversationHistory(false);
        return;
      }
      
      setIsLoadingConversationHistory(true);
      try {
        console.log('[ChatPage] Loading conversation history for user:', user.id);
        // Get all conversations (not filtered by source anymore)
        const response = await api.getUserConversations(user.id);
        console.log('[ChatPage] Conversation history response:', response);
        
        // Also get all starred conversations from Supabase
        const { data: starredFromDb } = await supabase
          .from('agent_conversations')
          .select('external_conversation_id, pinned, conversation_url, title, updated_at')
          .eq('user_id', user.id)
          .eq('pinned', true);
        
        if (response.conversations && Array.isArray(response.conversations)) {
          const allConversations = response.conversations.map((conv: any) => ({
            id: conv.conversation_id,
            title: conv.last_message_preview?.slice(0, 50) + "..." || "New Conversation",
            date: conv.last_updated,
            templateName: conv.template_name,
            messages: [],
            pinned: false
          }));

          // Get pinned status from Supabase for API conversations
          const conversationIds = allConversations.map(c => c.id);
          let updatedConversations = allConversations;
          
          if (conversationIds.length > 0) {
            const { data: chatHistoryData } = await supabase
              .from('agent_conversations')
              .select('external_conversation_id, pinned, conversation_url, title')
              .in('external_conversation_id', conversationIds)
              .eq('user_id', user.id);

            updatedConversations = allConversations.map(conv => {
              const dbRecord = chatHistoryData?.find(ch => ch.external_conversation_id === conv.id);
              return {
                ...conv,
                external_conversation_id: conv.id,
                pinned: dbRecord?.pinned || false,
                title: dbRecord?.title || conv.title
              };
            });
          }
          
          // Merge starred conversations that aren't in the API response
          if (starredFromDb && starredFromDb.length > 0) {
            const existingIds = new Set(updatedConversations.map(c => c.id));
            const missingStarred = starredFromDb
              .filter(s => s.external_conversation_id && !existingIds.has(s.external_conversation_id))
              .map(s => ({
                id: s.external_conversation_id!,
                title: s.title || 'Untitled Conversation',
                date: s.updated_at || new Date().toISOString(),
                templateName: undefined,
                messages: [],
                pinned: true,
                external_conversation_id: s.external_conversation_id
              }));
            
            if (missingStarred.length > 0) {
              console.log('[ChatPage] Adding', missingStarred.length, 'starred conversations from Supabase');
              updatedConversations = [...updatedConversations, ...missingStarred];
            }
          }
            
          console.log('[ChatPage] Setting conversation history:', updatedConversations.length, 'conversations');
          setConversationHistory(updatedConversations);
        } else {
          // No API conversations, but might have starred ones in Supabase
          if (starredFromDb && starredFromDb.length > 0) {
            const starredConvs = starredFromDb
              .filter(s => s.external_conversation_id)
              .map(s => ({
                id: s.external_conversation_id!,
                title: s.title || 'Untitled Conversation',
                date: s.updated_at || new Date().toISOString(),
                templateName: undefined,
                messages: [],
                pinned: true,
                external_conversation_id: s.external_conversation_id
              }));
            console.log('[ChatPage] Setting', starredConvs.length, 'starred conversations from Supabase only');
            setConversationHistory(starredConvs);
          } else {
            console.log('[ChatPage] No conversations found in response');
            setConversationHistory([]);
          }
        }
      } catch (error) {
        console.error('[ChatPage] Error loading conversation history:', error);
        setConversationHistory([]);
      } finally {
        console.log('[ChatPage] Finished loading conversation history');
        setIsLoadingConversationHistory(false);
      }
    };
    loadConversationHistory();
  }, [user?.id]);

  // Load sources and templates on component mount
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load sources (for display purposes)
        const sourcesData = await api.getSources();
        setSources(sourcesData);
        setIsLoadingSources(false);

        // Load templates
        const templatesResponse = await api.getPromptTemplates();
        setTemplates(templatesResponse.templates);
        
        // Set the active template as default
        const activeTemplate = templatesResponse.templates.find(t => t.is_active);
        if (activeTemplate) {
          setSelectedTemplateId(activeTemplate.id);
        } else if (templatesResponse.templates.length > 0) {
          setSelectedTemplateId(templatesResponse.templates[0].id);
        }
        setIsLoadingTemplates(false);

        // Welcome screen will show by default when no messages
        // No need to set a greeting message anymore
      } catch (error) {
        console.error('Failed to load data:', error);
        setIsLoadingSources(false);
        setIsLoadingTemplates(false);
      }
    };
    loadData();
  }, [searchParams]);

  // Handle template change
  const handleTemplateChange = async (templateId: string) => {
    try {
      // Activate the selected template
      await api.activatePromptTemplate(templateId);
      setSelectedTemplateId(templateId);
      
      // Update templates list to reflect new active state
      setTemplates(prev => prev.map(t => ({
        ...t,
        is_active: t.id === templateId
      })));
      
      const selectedTemplate = templates.find(t => t.id === templateId);
      
      toast({
        title: "Template activated",
        description: `Now using: ${selectedTemplate?.name}`,
      });
      
      // Start a new conversation when template changes
      setConversationId(`conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
      saveConversationToHistory();
      setConversationFiles([]);
      
      // Show greeting with new template context
      const greeting = `Hello! I'm now configured as: ${selectedTemplate?.name}. ${selectedTemplate?.description || 'How can I help you?'}`;
      startTypingGreeting(greeting);
      
    } catch (error) {
      console.error('Failed to activate template:', error);
      toast({
        title: "Error",
        description: "Failed to change template",
        variant: "destructive"
      });
    }
  };

  // Track if auto-send has been triggered
  const autoSendTriggeredRef = useRef(false);

  // Load conversation from URL parameter and handle pre-filled message
  useEffect(() => {
    const conversationParam = searchParams.get('conversation');
    const messageParam = searchParams.get('message');
    const docIdParam = searchParams.get('doc_id');

    // Prevent URL-based conversation reload from clobbering freshly restored snapshot state.
    if (isRestoringSnapshotRef.current) {
      return;
    }
    
    // Auto-restore conversation if URL has conversation ID and either no messages or different conversation
    // More defensive check - don't reload if already loading or if it's the same conversation
    if (conversationParam && user?.id && !isLoadingConversation && 
        conversationParam !== conversationId) {
      loadConversationFromAPI(conversationParam);
    }

    // Handle doc_id parameter first - set it before sending message
    if (docIdParam) {
      console.log('Document ID from URL:', docIdParam);
      setDocId(docIdParam);
      
      // Fetch document data to get section number
      const fetchDocumentData = async () => {
        try {
          const response = await fetch(`https://mackinac-backend-production.up.railway.app/documents/${docIdParam}`);
          if (response.ok) {
            const data = await response.json();
            setDocSectionNumber(data.section_number || null);
          }
        } catch (error) {
          console.error('Error fetching document data:', error);
          setDocSectionNumber(null);
        }
      };
      fetchDocumentData();
    } else {
      setDocId(null);
      setDocSectionNumber(null);
    }

    // Handle pre-filled message parameter - automatically send it
    if (messageParam && sources.length > 0 && !conversationParam && 
        messages.length === 0 && user?.id && !isLoading && 
        !autoSendTriggeredRef.current) {
      
      autoSendTriggeredRef.current = true;
      const decodedMessage = decodeURIComponent(messageParam);
      
      // Set input first
      setInput(decodedMessage);
      
      // Automatically send the message after a short delay
      setTimeout(() => {
          const sendAutoMessage = async () => {
          const userMessage: Message = {
            id: Date.now().toString(),
            content: decodedMessage,
            sender: "user",
            timestamp: new Date()
          };
          
          // Build conversation history from existing messages (exclude greeting and streaming messages)
          // This should be done BEFORE adding the new messages to state
          const conversationHistory = messages
            .filter(msg => 
              msg.id !== 'ai-greeting' && 
              !msg.isStreaming && 
              msg.content.trim() !== '' &&
              (msg.sender === 'user' || msg.sender === 'ai')
            )
            .map(msg => ({
              role: msg.sender === 'user' ? 'user' : 'assistant',
              content: msg.content
            }));
          
          // Generate conversation_id if it doesn't exist (for first message)
          const currentConversationId = conversationId || `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
          if (!conversationId) {
            setConversationId(currentConversationId);
          }
          
          setMessages(prev => [...prev, userMessage]);
          setInput("");
          setIsLoading(true);

          // Create streaming AI message
          const aiMessageId = `ai-${Date.now()}`;
          const aiMessage: Message = {
            id: aiMessageId,
            content: "",
            sender: "ai",
            timestamp: new Date(),
            isStreaming: true,
            streamStartMs: Date.now(),
            timeToFirstTokenMs: undefined
          };
          setMessages(prev => [...prev, aiMessage]);

          try {
            if (api.simpleChatStream) {
              
              await api.simpleChatStream(
                user.id,
                decodedMessage,
                currentConversationId,
                undefined,
                docIdParam || undefined,
                undefined,
                conversationHistory.length > 0 ? conversationHistory : undefined,
                webSearchEnabled, // Pass web search toggle state
                selectedChatModel,
                (data) => {
                  console.log('Auto-send token received:', data);
                  setMessages(prev => prev.map(msg => {
                    if (msg.id === aiMessageId) {
                      if (data.field === 'answer') {
                        const next: Message = {
                          ...msg,
                          streamingAnswer: (msg.streamingAnswer || '') + data.content,
                        };
                        if (
                          next.timeToFirstTokenMs === undefined &&
                          typeof next.streamStartMs === "number" &&
                          typeof data.content === "string" &&
                          data.content.length > 0
                        ) {
                          next.timeToFirstTokenMs = Date.now() - next.streamStartMs;
                        }
                        return next;
                      } else if (data.field === 'references') {
                        return { ...msg, streamingReferences: (msg.streamingReferences || '') + data.content };
                      }
                    }
                    return msg;
                  }));
                },
                (message) => {
                  console.log('Auto-send status:', message);
                },
                (data) => {
                  console.log('Auto-send final data:', data);
                  setMessages(prev => prev.map(msg => {
                    if (msg.id === aiMessageId) {
                      return { 
                        ...msg, 
                        answer: data.answer,
                        references: data.references,
                        content: data.answer,
                        isStreaming: false 
                      };
                    }
                    return msg;
                  }));
                },
                (data) => {
                  console.log('Auto-send completion:', data);
                  setIsLoading(false);
                  
                  // Update conversation ID if returned
                  if (data.conversation_id) {
                    setConversationId(data.conversation_id);
                  }
                  
                  // Remove the message parameter from URL to prevent re-sending, but keep conversation context
                  // Use window.history.replaceState to avoid triggering useEffect
                  const newSearchParams = new URLSearchParams(window.location.search);
                  newSearchParams.delete('message');
                  newSearchParams.delete('from');
                  
                  if (data.conversation_id) {
                    newSearchParams.set('conversation', data.conversation_id);
                  }
                  
                  const newUrl = newSearchParams.toString() 
                    ? `/chat?${newSearchParams.toString()}` 
                    : '/chat';
                  window.history.replaceState({}, '', newUrl);
                  
                  setTimeout(() => saveConversationToHistory(), 100);
                },
                (error) => {
                  console.error('Auto-send error:', error);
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
            }
          } catch (error) {
            console.error('Auto-send streaming error:', error);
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
          }
        };
        
        sendAutoMessage();
      }, 100);
    }
    
  }, [searchParams, user?.id, sources, messages.length, conversationId, isLoading]);

  // Function to load conversation from API
  const loadConversationFromAPI = async (conversationId: string) => {
    if (!user?.id) {
      console.error('🔍 [loadConversationFromAPI] No user ID found');
      return;
    }
    setIsLoadingConversation(true);
    try {
      console.log('🔍 [loadConversationFromAPI] Starting to load conversation:', conversationId);
      console.log('🔍 [loadConversationFromAPI] User ID:', user.id);
      
      const conversation = await api.getConversation(user.id, conversationId);
      
      console.log('🔍 [loadConversationFromAPI] API response received:', {
        hasConversation: !!conversation,
        hasMessages: !!conversation?.messages,
        messageCount: conversation?.messages?.length || 0,
        conversationData: JSON.stringify(conversation, null, 2)
      });
      
      if (conversation && conversation.messages) {
        console.log('✅ [loadConversationFromAPI] Processing', conversation.messages.length, 'messages');
        
        // Convert API messages to local Message format
        const convertedMessages: Message[] = conversation.messages.map((msg: any, index: number) => ({
          id: `${conversationId}-${index}`,
          content: msg.content,
          sender: msg.role === 'user' ? 'user' : 'ai',
          timestamp: new Date(msg.timestamp),
          // Map additional fields that might be present in stored conversations
          references: msg.references || null,
          sources: msg.sources || [], // Preserve sources from stored conversation
          metadata: msg.metadata || undefined,
          // Parse references for past conversations to ensure proper display
          ...(msg.role === 'assistant' && msg.content ? (() => {
            const { content, references } = parseReferences(msg.content);
            return {
              content,
              references: references || msg.references // Use parsed references or fallback to stored references
            };
          })() : {})
        }));
        
        console.log('✅ [loadConversationFromAPI] Converted messages:', convertedMessages);
        setMessages(convertedMessages);
        setConversationId(conversationId);
        console.log('✅ [loadConversationFromAPI] Successfully loaded conversation');
      } else {
        console.error('❌ [loadConversationFromAPI] No conversation data returned');
        console.log('❌ [loadConversationFromAPI] Response was:', conversation);
        toast({
          title: "Conversation not found",
          description: "This conversation could not be loaded.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('❌ [loadConversationFromAPI] Error loading conversation:', error);
      console.error('❌ [loadConversationFromAPI] Error details:', JSON.stringify(error, null, 2));
      toast({
        title: "Failed to load conversation",
        description: "There was an error loading this conversation. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsLoadingConversation(false);
      console.log('🔍 [loadConversationFromAPI] Finished loading attempt');
    }
  };

  // Function to save conversation to history
  const saveConversationToHistory = () => {
    if (messages.length <= 1) return; // Don't save greeting-only conversations

    const activeTemplate = templates.find(t => t.is_active);
    const conversation = {
      id: conversationId,
      title: messages.find(m => m.sender === "user")?.content.slice(0, 50) + "..." || "New Conversation",
      date: new Date().toISOString(),
      templateName: activeTemplate?.name,
      messages: messages
    };
    const updatedHistory = [conversation, ...conversationHistory.filter(c => c.id !== conversationId)];
    setConversationHistory(updatedHistory);
    // Note: Conversation is automatically saved via the API when messages are sent
    // This local history is just for the UI state during the session
  };

  // Function to load conversation from history
  const loadConversation = async (conversation: typeof conversationHistory[0]) => {
    console.log('🔍 [loadConversation] Starting to load conversation:', conversation);
    
    if (!user?.id) {
      console.error('❌ [loadConversation] No user ID found');
      return;
    }
    
    // Use external_conversation_id for the API call and URL (this is the backend's conversation ID)
    const conversationIdToLoad = conversation.external_conversation_id || conversation.id;
    
    console.log('🔍 [loadConversation] Conversation details:', {
      displayId: conversation.id,
      externalId: conversation.external_conversation_id,
      usingId: conversationIdToLoad,
      title: conversation.title,
      lastMessage: (conversation as any).last_message,
      conversationUrl: (conversation as any).conversation_url
    });
    
    // Close history drawer as soon as a conversation is selected.
    setIsHistoryPanelOpen(false);

    // Update URL FIRST, before loading data
    console.log('🔍 [loadConversation] Updating URL to:', `/chat?conversation=${conversationIdToLoad}`);
    navigate(`/chat?conversation=${conversationIdToLoad}`, { replace: true });
    
    // History panel is always visible, no need to close it
    setIsLoadingConversation(true);
    setConversationFiles([]); // Clear files when loading different conversation
    
    try {
      console.log('✅ [loadConversation] Calling loadConversationFromAPI with ID:', conversationIdToLoad);
      await loadConversationFromAPI(conversationIdToLoad);
      console.log('✅ [loadConversation] Successfully loaded conversation');
    } catch (error) {
      console.error('❌ [loadConversation] Error loading conversation:', error);
      console.error('❌ [loadConversation] Error details:', JSON.stringify(error, null, 2));
    } finally {
      setIsLoadingConversation(false);
      console.log('🔍 [loadConversation] Finished loading attempt');
    }
  };

  // Utility function to format conversation time (uses centralized utility)
  const formatConversationTime = formatConversationTimeUtil;

  // Function to delete conversation from history
  const deleteConversation = (conversationId: string) => {
    const updatedHistory = conversationHistory.filter(c => c.id !== conversationId);
    setConversationHistory(updatedHistory);
    setDeleteConfirmId(null); // Reset confirmation state
    // Note: We're just removing from local state for now
    // In a full implementation, you might want to call an API to delete the conversation
  };

  // Function to pin/unpin conversation - uses shared context for sidebar animation
  const toggleConversationPin = async (conversationId: string) => {
    const conversation = conversationHistory.find(c => c.id === conversationId);
    if (!conversation) return;

    const newPinnedState = !conversation.pinned;
    
    // Update local state immediately for responsive UI
    const updatedHistory = conversationHistory.map(c => 
      c.id === conversationId ? { ...c, pinned: newPinnedState } : c
    );
    setConversationHistory(updatedHistory);

    // Use shared context to update sidebar (with animation)
    await toggleStar(conversationId, conversation.title || conversationTitle || 'Untitled Conversation');
  };

  // Sort conversations: pinned first, then by date
  const sortedConversationHistory = [...conversationHistory].sort((a, b) => {
    if (a.pinned && !b.pinned) return -1;
    if (!a.pinned && b.pinned) return 1;
    return new Date(b.date).getTime() - new Date(a.date).getTime();
  });

  // Auto-scroll to bottom when returning from a reference link
  useEffect(() => {
    const fromParam = searchParams.get('from');
    
    if (fromParam === 'chat' && messages.length > 0) {
      // Force scroll to bottom when returning from a reference
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ 
          behavior: "smooth", 
          block: "end" 
        });
        
        // Clean up the 'from' parameter from URL
        const newSearchParams = new URLSearchParams(searchParams);
        newSearchParams.delete('from');
        const newUrl = newSearchParams.toString() 
          ? `/chat?${newSearchParams.toString()}`
          : '/chat';
        navigate(newUrl, { replace: true });
      }, 100);
    }
  }, [searchParams, messages.length, navigate]);

  // Claude Desktop-style auto-scroll: scroll once to show start of AI response, then stop
  useEffect(() => {
    const lastMessage = messages[messages.length - 1];
    
    // Only handle new AI streaming messages
    if (!lastMessage || lastMessage.sender !== 'ai' || !lastMessage.isStreaming) {
      return;
    }
    
    // If we've already scrolled for this message, do nothing (let user scroll manually)
    if (hasScrolledToCurrentMessageRef.current === lastMessage.id) {
      return;
    }
    
    // Find the AI message container and scroll it to the top of viewport ONCE
    if (chatContainerRef.current) {
      const messageElements = chatContainerRef.current.querySelectorAll('[data-message-id]');
      const lastMessageElement = Array.from(messageElements).find(
        el => el.getAttribute('data-message-id') === lastMessage.id
      ) as HTMLElement | undefined;
      
      if (lastMessageElement) {
        // Scroll ONCE to position the message at the top of the viewport
        lastMessageElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
        
        // Mark that we've scrolled for this message - no more auto-scrolling
        hasScrolledToCurrentMessageRef.current = lastMessage.id;
      }
    }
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
    const {
      supabase
    } = await import('../lib/supabase');
    const attachments: FileAttachment[] = [];
    for (const file of files) {
      const fileName = `${user!.id}/${conversationId}/${Date.now()}_${file.name}`;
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
        url: publicUrl,
        previewUrl: file.type.startsWith('image/') ? publicUrl : undefined
      });
    }
    return attachments;
  };
  const handleSendMessage = async () => {
    if (!input.trim() && selectedFiles.length === 0 || !user || isLoading) return;
    setUploadingFiles(true);
    let attachments: FileAttachment[] = [];

    // Upload files if any are selected
    if (selectedFiles.length > 0) {
      try {
        attachments = await uploadFilesToSupabase(selectedFiles);
        // Add successfully uploaded files to conversation files
        setConversationFiles(prev => [...prev, ...attachments]);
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
    
    // Build conversation history from existing messages (exclude greeting and streaming messages)
    // This should be done BEFORE adding the new messages to state
    const conversationHistory = messages
      .filter(msg => 
        msg.id !== 'ai-greeting' && 
        !msg.isStreaming && 
        msg.content.trim() !== '' &&
        (msg.sender === 'user' || msg.sender === 'ai')
      )
      .map(msg => ({
        role: msg.sender === 'user' ? 'user' : 'assistant',
        content: msg.content
      }));
    
    // Generate conversation_id if it doesn't exist (for first message)
    const currentConversationId = conversationId || `conv_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    if (!conversationId) {
      setConversationId(currentConversationId);
    }
    
    // Auto-generate title from first message
    if (messages.length === 0 && messageText.trim()) {
      generateTitleFromMessage(messageText.trim());
    }
    
    setMessages(prev => [...prev, userMessage]);
    // Reset scroll tracking for new conversation turn
    hasScrolledToCurrentMessageRef.current = null;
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
      isStreaming: true,
      streamStartMs: Date.now(),
      timeToFirstTokenMs: undefined
    };
    setMessages(prev => [...prev, aiMessage]);

    // Use the new simple chat stream API with fallback to legacy implementation
    try {
      // Try the new simple chat stream API first
      if (api.simpleChatStream) {
        await api.simpleChatStream(
          user.id,
          messageText,
          currentConversationId,
          undefined, // No source_id - query all sources
          docId || undefined,
          selectedFiles.length > 0 ? selectedFiles : undefined,
          conversationHistory.length > 0 ? conversationHistory : undefined,
          webSearchEnabled, // Pass web search toggle state
          selectedChatModel,
          // onToken
          (data) => {
            console.log('Token received:', data);
            setMessages(prev => prev.map(msg => {
              if (msg.id === aiMessageId) {
                if (data.field === 'answer') {
                  const next: Message = {
                    ...msg,
                    streamingAnswer: (msg.streamingAnswer || '') + data.content,
                  };
                  if (
                    next.timeToFirstTokenMs === undefined &&
                    typeof next.streamStartMs === "number" &&
                    typeof data.content === "string" &&
                    data.content.length > 0
                  ) {
                    next.timeToFirstTokenMs = Date.now() - next.streamStartMs;
                  }
                  return next;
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
          (data) => {
            console.log('Completion data:', data);
            setIsLoading(false);
            setTimeout(() => saveConversationToHistory(), 100);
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
            conversation_id: conversationId || undefined
            // No source_id - query all sources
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
                  // Update URL to include conversation ID for persistence
                  navigate(`/chat?conversation=${data.conversation_id}`, { replace: true });
                } else if (data.type === 'content' || data.content) {
                  // Update the streaming message with new content
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    content: msg.content + data.content,
                    ...(msg.timeToFirstTokenMs === undefined &&
                    typeof msg.streamStartMs === "number" &&
                    typeof data.content === "string" &&
                    data.content.length > 0
                      ? { timeToFirstTokenMs: Date.now() - msg.streamStartMs }
                      : {})
                  } : msg));
                } else if (data.sources) {
                  // Add sources to the message
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    sources: data.sources
                  } : msg));
                } else if (data.type === 'done' || data.total_chunks) {
                  // Mark streaming as complete and parse references and sections
                  setMessages(prev => prev.map(msg => {
                    if (msg.id === aiMessageId) {
                      const {
                        content,
                        references
                      } = parseReferences(msg.content);
                      const parsedSections = parseLegalContent(content);
                      return {
                        ...msg,
                        content,
                        references,
                        parsedSections,
                        isStreaming: false
                      };
                    }
                    return msg;
                  }));
                  setIsLoading(false);
                  setTimeout(() => saveConversationToHistory(), 100);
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
        ? { ...msg, feedback: { ...msg.feedback, liked: msg.feedback?.liked === true ? undefined : true } }
        : msg
    ));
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

  const handleRegenerateMessage = async (messageId: string) => {
    if (!user || isLoading) return;
    
    const messageIndex = messages.findIndex(m => m.id === messageId);
    if (messageIndex === -1 || messageIndex === 0) return;
    
    const messageToRegenerate = messages[messageIndex];
    if (messageToRegenerate.sender !== 'ai') return;
    
    // Find the last user message before this AI message
    let userMessageIndex = messageIndex - 1;
    while (userMessageIndex >= 0 && messages[userMessageIndex].sender !== 'user') {
      userMessageIndex--;
    }
    
    if (userMessageIndex === -1) return;
    const userMessage = messages[userMessageIndex];
    
    // Save current version and add a new streaming version
    setMessages(prev => prev.map(msg => {
      if (msg.id === messageId) {
        // Initialize versions array if it doesn't exist
        const versions = msg.versions || [{
          id: msg.id,
          content: msg.content,
          answer: msg.answer,
          references: msg.references,
          sources: msg.sources,
          timestamp: msg.timestamp
        }];
        
        // Add new streaming version
        const newVersionId = `${msg.id}-v${versions.length}`;
        versions.push({
          id: newVersionId,
          content: "",
          answer: "",
          references: null,
          sources: [],
          timestamp: new Date()
        });
        
        return {
          ...msg,
          versions,
          currentVersionIndex: versions.length - 1,
          content: "",
          answer: "",
          references: null,
          sources: [],
          isStreaming: true,
          streamingAnswer: "",
          streamingReferences: "",
          streamStartMs: Date.now(),
          timeToFirstTokenMs: undefined
        };
      }
      return msg;
    }));
    
    setIsLoading(true);
    
    try {
      if (api.simpleChatStream) {
        await api.simpleChatStream(
          user.id,
          userMessage.content,
          conversationId || undefined,
          undefined,
          docId || undefined,
          undefined,
          undefined, // conversation history
          webSearchEnabled, // Pass web search toggle state
          selectedChatModel,
          // onToken callback
          (data) => {
            setMessages(prev => prev.map(msg => {
              if (msg.id === messageId) {
                const updatedVersions = [...(msg.versions || [])];
                const currentIdx = msg.currentVersionIndex ?? 0;
                
                if (data.field === 'answer') {
                  const hasFirstToken =
                    msg.timeToFirstTokenMs === undefined &&
                    typeof msg.streamStartMs === "number" &&
                    typeof data.content === "string" &&
                    data.content.length > 0;

                  const currentAnswer = updatedVersions[currentIdx]?.answer || '';
                  updatedVersions[currentIdx] = {
                    ...updatedVersions[currentIdx],
                    answer: currentAnswer + data.content,
                    content: currentAnswer + data.content
                  };
                  
                  return { 
                    ...msg, 
                    versions: updatedVersions,
                    streamingAnswer: (msg.streamingAnswer || '') + data.content,
                    content: updatedVersions[currentIdx].content,
                    ...(hasFirstToken
                      ? { timeToFirstTokenMs: Date.now() - (msg.streamStartMs as number) }
                      : {})
                  };
                } else if (data.field === 'references') {
                  const currentRefs = updatedVersions[currentIdx]?.references || '';
                  updatedVersions[currentIdx] = {
                    ...updatedVersions[currentIdx],
                    references: currentRefs + data.content
                  };
                  
                  return { 
                    ...msg, 
                    versions: updatedVersions,
                    streamingReferences: (msg.streamingReferences || '') + data.content,
                    references: updatedVersions[currentIdx].references
                  };
                }
              }
              return msg;
            }));
          },
          // onStatus callback
          (message) => {
            console.log('Regenerate status:', message);
          },
          // onFinal callback
          (data) => {
            setMessages(prev => prev.map(msg => {
              if (msg.id === messageId) {
                const updatedVersions = [...(msg.versions || [])];
                const currentIdx = msg.currentVersionIndex ?? 0;
                
                updatedVersions[currentIdx] = {
                  ...updatedVersions[currentIdx],
                  answer: data.answer,
                  content: data.answer,
                  references: data.references,
                  sources: data.sources,
                  timestamp: new Date()
                };
                
                return { 
                  ...msg, 
                  versions: updatedVersions,
                  answer: data.answer,
                  references: data.references,
                  content: data.answer,
                  sources: data.sources,
                  isStreaming: false 
                };
              }
              return msg;
            }));
          },
          // onCompletion callback
          (data) => {
            console.log('Regeneration complete:', data);
            setIsLoading(false);
            setTimeout(() => saveConversationToHistory(), 100);
          },
          // onError callback
          (error) => {
            console.error('Regeneration error:', error);
            setMessages(prev => prev.map(msg => {
              if (msg.id === messageId) {
                // Remove the failed version
                const versions = msg.versions?.slice(0, -1) || [];
                const previousIdx = versions.length - 1;
                
                return {
                  ...msg,
                  versions,
                  currentVersionIndex: previousIdx,
                  content: versions[previousIdx]?.content || msg.content,
                  answer: versions[previousIdx]?.answer || msg.answer,
                  references: versions[previousIdx]?.references || msg.references,
                  sources: versions[previousIdx]?.sources || msg.sources,
                  isStreaming: false
                };
              }
              return msg;
            }));
            setIsLoading(false);
          }
        );
      }
    } catch (error) {
      console.error('Regenerate failed:', error);
      toast({
        title: "Regeneration Failed",
        description: "Unable to regenerate the response. Please try again.",
        variant: "destructive",
      });
      setIsLoading(false);
    }
  };

  const handlePreviousVersion = (messageId: string) => {
    setMessages(prev => prev.map(msg => {
      if (msg.id === messageId && msg.versions && msg.currentVersionIndex !== undefined) {
        const newIndex = Math.max(0, msg.currentVersionIndex - 1);
        const version = msg.versions[newIndex];
        
        return {
          ...msg,
          currentVersionIndex: newIndex,
          content: version.content,
          answer: version.answer,
          references: version.references,
          sources: version.sources
        };
      }
      return msg;
    }));
  };

  const handleNextVersion = (messageId: string) => {
    setMessages(prev => prev.map(msg => {
      if (msg.id === messageId && msg.versions && msg.currentVersionIndex !== undefined) {
        const newIndex = Math.min(msg.versions.length - 1, msg.currentVersionIndex + 1);
        const version = msg.versions[newIndex];
        
        return {
          ...msg,
          currentVersionIndex: newIndex,
          content: version.content,
          answer: version.answer,
          references: version.references,
          sources: version.sources
        };
      }
      return msg;
    }));
  };

  // Auto-generate title from first user message
  const generateTitleFromMessage = async (message: string, convId?: string) => {
    const title = message.slice(0, 50) + (message.length > 50 ? "..." : "");
    setConversationTitle(title);
    
    // Save to database
    const targetConvId = convId || conversationId;
    if (targetConvId) {
      try {
        const userId = (await supabase.auth.getUser()).data.user?.id;
        if (userId) {
          await supabase
            .from('agent_conversations')
            .upsert({
              user_id: userId,
              external_conversation_id: targetConvId,
              conversation_url: `/chat?conversation=${targetConvId}`,
              title: title,
            }, {
              onConflict: 'user_id,external_conversation_id'
            });
        }
      } catch (error) {
        console.error('Error saving auto-generated title to database:', error);
      }
    }
    
    return title;
  };

  // Handle renaming any conversation
  const handleRenameConversation = async (convId: string, newTitle: string) => {
    if (!newTitle.trim()) return;
    
    const trimmedTitle = newTitle.trim();
    
    // Update in conversation history
    setConversationHistory(prev => prev.map(conv => 
      conv.id === convId ? { ...conv, title: trimmedTitle } : conv
    ));
    
    // Update current title if it's the active conversation
    if (convId === conversationId) {
      setConversationTitle(trimmedTitle);
    }
    
    // Save to database
    try {
      const userId = (await supabase.auth.getUser()).data.user?.id;
      if (userId) {
        await supabase
          .from('agent_conversations')
          .upsert({
            user_id: userId,
            external_conversation_id: convId,
            conversation_url: `/chat?conversation=${convId}`,
            title: trimmedTitle,
          }, {
            onConflict: 'user_id,external_conversation_id'
          });
      }
    } catch (error) {
      console.error('Error saving renamed title to database:', error);
    }
  };

  const chatArea = (
    <div className="flex flex-col min-w-0 h-full">
        {/* Document context banner - shows when chatting about a specific document */}
        {docId && showDocBanner && documentData && (
          <DocumentContextBanner
            docId={docId}
            source={documentData.source}
            sectionNumber={documentData.section_number}
            title={documentData.raw_data?.title || documentData.title}
            onDismiss={() => setShowDocBanner(false)}
          />
        )}
      
      {/* Welcome Screen or Chat Messages */}
      {isLoadingConversation && messages.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : showWelcomeScreen ? (
        <ChatWelcomeScreen
          userName={user?.name || ""}
          input={input}
          onInputChange={setInput}
          onSend={handleSendMessage}
          onSuggestionClick={triggerSuggestionSend}
          onKeyPress={handleKeyPress}
          onFileSelect={handleFileSelect}
          selectedFiles={selectedFiles}
          onRemoveFile={removeFile}
          isLoading={isLoading}
          isLoadingTemplates={isLoadingTemplates}
          uploadingFiles={uploadingFiles}
          templates={templates}
          selectedTemplateId={selectedTemplateId}
          onTemplateChange={handleTemplateChange}
          webSearchEnabled={webSearchEnabled}
          onWebSearchToggle={() => setWebSearchEnabled(!webSearchEnabled)}
          availableChatModels={AVAILABLE_CHAT_MODELS}
          selectedChatModel={selectedChatModel}
          onChatModelChange={setSelectedChatModel}
        />
      ) : (
        <>
          <div className="flex-1 relative">
            <div ref={chatContainerRef} className="absolute inset-0 overflow-y-auto bg-background scroll-smooth">
              <div className="max-w-3xl mx-auto p-4 space-y-4">
            {messages.map(message => <div
              key={message.id} 
              data-message-id={message.id}
              className={`flex gap-3 ${message.sender === "user" ? "justify-end" : "justify-start"} transition-all duration-200 ease-out`}
            >
              {message.sender === "ai" && (
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
                  {message.isStreaming && !message.content && !message.streamingAnswer ? (
                    <ThinkingGridLoader />
                  ) : (
                    <Bot className="h-4 w-4 text-primary-foreground" />
                  )}
                </div>
              )}
              {message.sender === "user" ? <div className="flex items-start gap-3 max-w-2xl p-3 rounded-lg bg-muted">
                <div className="flex-1">
                  {message.content && <p className="text-sm text-foreground">{message.content}</p>}
                  {message.attachments && message.attachments.length > 0 && <div className={`${message.content ? 'mt-3' : ''}`}>
                    <div className={`grid gap-2 ${message.attachments.length === 1 ? 'grid-cols-1 max-w-xs' : message.attachments.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'}`}>
                      {message.attachments.map(attachment => {
                        const FileIcon = getFileIcon(attachment.type);
                        const isImage = attachment.type.startsWith('image/');
                        const isPDF = attachment.type.includes('pdf');
                        return <a key={attachment.id} href={attachment.url} target="_blank" rel="noopener noreferrer" className="group relative block overflow-hidden rounded-lg border border-border hover:border-border/80 transition-all hover:shadow-md bg-background" title={`Open ${attachment.name}`}>
                          <div className="aspect-square flex items-center justify-center overflow-hidden">
                            {isImage && attachment.previewUrl ? <img src={attachment.previewUrl} alt={attachment.name} className="w-full h-full object-cover" loading="lazy" /> : <div className="flex flex-col items-center justify-center p-6">
                              <FileIcon className="h-12 w-12 text-muted-foreground" />
                              {isPDF && <span className="text-xs mt-2 text-muted-foreground font-medium">PDF</span>}
                            </div>}
                            <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                              <ExternalLink className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                            </div>
                          </div>
                          <div className="px-2 py-1.5 bg-muted border-t border-border">
                            <p className="text-xs font-medium truncate text-foreground/80">{attachment.name}</p>
                          </div>
                        </a>;
                      })}
                    </div>
                  </div>}
                </div>
                <Avatar className="w-8 h-8 flex-shrink-0">
                  <AvatarImage src={profile?.avatar_url || "/default-avatar.jpg"} alt="User" />
                  <AvatarFallback>{profile?.name?.charAt(0) || "U"}</AvatarFallback>
                </Avatar>
              </div> : <div className="flex-1 max-w-3xl">
                {typeof message.timeToFirstTokenMs === "number" && (
                  <div className="mb-1 text-xs text-muted-foreground tabular-nums">
                    {(message.timeToFirstTokenMs / 1000).toFixed(1)}s
                  </div>
                )}

                {message.isStreaming && !message.content && !message.streamingAnswer ? <StreamingTimer isRunning={true} /> : <ChatHighlightedContent
                  conversationId={conversationId}
                  messageId={message.id}
                  onHighlightClick={(highlightId) => {
                    // Find the highlight and open drawer for editing
                    const highlight = highlights.find(h => h.id === highlightId);
                    if (highlight) {
                      setTextToHighlight(highlight.text);
                      setMessageIdToHighlight(highlight.messageId || null);
                      setEditingHighlightId(highlightId);
                      setIsHighlightDrawerOpen(true);
                    }
                  }}
                >
                  <div 
                    className="prose prose-sm max-w-none dark:prose-invert"
                    onMouseUp={(e) => handleTextSelection(e, message.id)}
                  >
                    <div className="prose prose-sm max-w-none prose-headings:font-semibold prose-p:leading-relaxed prose-a:text-primary hover:prose-a:text-primary/80 dark:prose-invert">
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]} 
                        rehypePlugins={[rehypeRaw]}
                        components={{
                          a: ({node, href, children, ...props}) => {
                            const transformedHref = normalizeInternalLinks(href || '');
                            const isInternal = transformedHref.startsWith('/library') || transformedHref.startsWith('/document') || transformedHref.startsWith('/regulation');
                            
                            if (isInternal) {
                              const docInfo = extractDocIdFromUrl(transformedHref);
                              return (
                                <a 
                                  href={transformedHref} 
                                  onClick={(e) => {
                                    e.preventDefault();
                                    if (docInfo) {
                                      // Open in side panel tab
                                      openDocumentTab({
                                        id: docInfo.docId,
                                        title: String(children) || docInfo.title,
                                        regulationId: String(children) || docInfo.title,
                                      });
                                    } else {
                                      // Fallback to navigation for non-document internal links
                                      const separator = transformedHref.includes('?') ? '&' : '?';
                                      const returnUrl = `${transformedHref}${separator}from=chat&conversation=${conversationId}`;
                                      navigate(returnUrl);
                                    }
                                  }}
                                  className="text-primary hover:text-primary/80 underline underline-offset-2"
                                  {...props}
                                >
                                  {children}
                                </a>
                              );
                            }
                            
                            return (
                              <a 
                                href={transformedHref} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="text-primary hover:text-primary/80 underline underline-offset-2 inline-flex items-center gap-0.5"
                                {...props}
                              >
                                {children}
                                <ExternalLink className="h-3 w-3 inline-block ml-0.5" />
                              </a>
                            );
                          },
                          table: ({node, ...props}) => (
                            <div className="overflow-x-auto my-4">
                              <table className="min-w-full border-collapse border border-border" {...props} />
                            </div>
                          ),
                          thead: ({node, ...props}) => (
                            <thead className="bg-muted" {...props} />
                          ),
                          th: ({node, ...props}) => (
                            <th className="border border-border px-3 py-2 text-left font-semibold" {...props} />
                          ),
                          td: ({node, ...props}) => (
                            <td className="border border-border px-3 py-2" {...props} />
                          ),
                          code: ({node, className, children, ...props}) => {
                            const match = /language-(\w+)/.exec(className || '');
                            const isInline = !match;
                            return isInline ? (
                              <code className="bg-muted px-1 py-0.5 rounded text-sm" {...props}>
                                {children}
                              </code>
                            ) : (
                              <code className={`${className} block bg-muted p-3 rounded overflow-x-auto`} {...props}>
                                {children}
                              </code>
                            );
                          }
                        }}
                      >
                        {message.streamingAnswer || message.content}
                      </ReactMarkdown>
                    </div>
                  </div>
                </ChatHighlightedContent>}
                
                {(message.references || message.streamingReferences) && <details className="mt-3 group">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                    References
                  </summary>
                  <div className="mt-2 pl-4 border-l-2 border-muted text-xs text-muted-foreground" dangerouslySetInnerHTML={{
                    __html: normalizeLinksInHTML(message.streamingReferences || message.references || '', conversationId)
                  }} />
                </details>}
                
                {message.sources && message.sources.length > 0 && <details className="mt-3 group">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                    Sources ({message.sources.length})
                  </summary>
                  <div className="mt-2 space-y-2 max-h-[300px] overflow-y-auto">
                    {message.sources.map((source: any, idx: number) => {
                      const sourceUrl = source.document_url || source.url;
                      const sourceTitle = source.title || source.document_title || `Source ${idx + 1}`;
                      return (
                        <div key={idx} className="pl-4 border-l-2 border-muted text-xs">
                          {sourceUrl ? <a href={normalizeInternalLinks(sourceUrl)} target={sourceUrl.startsWith('/') ? '_self' : '_blank'} rel="noopener noreferrer" className="font-medium text-primary hover:underline flex items-center gap-1" onClick={(e) => {
                            const transformedUrl = normalizeInternalLinks(sourceUrl);
                            if (transformedUrl.startsWith('/')) {
                              e.preventDefault();
                              const docInfo = extractDocIdFromUrl(transformedUrl);
                              if (docInfo) {
                                // Open in side panel tab
                                openDocumentTab({
                                  id: docInfo.docId,
                                  title: sourceTitle,
                                  regulationId: sourceTitle,
                                });
                              } else {
                                const separator = transformedUrl.includes('?') ? '&' : '?';
                                navigate(`${transformedUrl}${separator}from=chat&conversation=${conversationId}`);
                              }
                            }
                          }}>
                            {sourceTitle}
                            <ExternalLink className="h-3 w-3" />
                          </a> : <span className="font-medium">{sourceTitle}</span>}
                          {source.relevance_score && <div className="text-[10px] text-muted-foreground mt-0.5">
                            Relevance: {(source.relevance_score * 100).toFixed(0)}%
                          </div>}
                          {source.content && <div className="text-gray-600 dark:text-gray-300 mt-1 text-[11px] leading-tight">
                            {source.content.slice(0, 150)}...
                          </div>}
                        </div>
                      );
                    })}
                  </div>
                </details>}
                
                {/* AI Message Actions - positioned underneath the chat bubble */}
                {!message.isStreaming && <div className="flex gap-2 mt-2 items-center">
                  {/* Version Navigation - only show if multiple versions exist */}
                  {message.versions && message.versions.length > 1 && (
                    <div className="flex items-center gap-1 mr-2">
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handlePreviousVersion(message.id)}
                        disabled={(message.currentVersionIndex ?? 0) === 0}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-primary disabled:opacity-30"
                        title="Previous version"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      
                      <span className="text-xs text-muted-foreground font-medium px-2 min-w-[40px] text-center">
                        {(message.currentVersionIndex ?? 0) + 1}/{message.versions.length}
                      </span>
                      
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleNextVersion(message.id)}
                        disabled={(message.currentVersionIndex ?? 0) === message.versions.length - 1}
                        className="h-8 w-8 p-0 text-muted-foreground hover:text-primary disabled:opacity-30"
                        title="Next version"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                  
                  {/* Regenerate response - MOVED TO FIRST POSITION */}
                  <Button variant="ghost" size="sm" onClick={() => handleRegenerateMessage(message.id)} disabled={isLoading} className="h-8 w-8 p-0 text-muted-foreground hover:text-shakespeare-600 hover:bg-shakespeare-50 disabled:opacity-50" title="Regenerate response">
                    <RefreshCw className="h-4 w-4" />
                  </Button>
                  
                  {/* Thumbs up */}
                  <Button variant="ghost" size="sm" onClick={() => handleThumbsUp(message.id)} className={`h-8 w-8 p-0 hover:bg-shakespeare-100 ${message.feedback?.liked === true ? 'text-shakespeare-500 bg-shakespeare-100' : 'text-muted-foreground hover:text-shakespeare-500'}`} title="Like this response">
                    <ThumbsUp className={`h-4 w-4 ${message.feedback?.liked === true ? 'fill-current' : ''}`} />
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
            </div>)}
            <div ref={messagesEndRef} />
              </div>
            </div>

            {/* Scroll to Bottom Button - positioned above input area */}
            {showScrollButton && (
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20">
                <Button
                  onClick={scrollToBottom}
                  size="sm"
                  variant="secondary"
                  className="rounded-full shadow-lg hover:shadow-xl transition-all border border-border"
                  title="Scroll to bottom"
                >
                  <ChevronDown className="h-4 w-4" />
                </Button>
              </div>
            )}
          </div>

          <div className="p-4 bg-background">
            <div className="max-w-3xl mx-auto space-y-3">
              {/* File Preview Area */}
              {selectedFiles.length > 0 && <div className="p-3 bg-muted rounded-lg">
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

              {/* Textarea Row */}
              <div className="border border-input rounded-lg bg-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2">
                <Textarea 
                  ref={chatInputRef}
                  value={input} 
                  onChange={e => setInput(e.target.value)} 
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={isLoadingTemplates ? "Loading templates..." : "Type your message..."} 
                  className="min-h-[60px] max-h-[200px] resize-none border-0 focus-visible:ring-0 focus-visible:ring-offset-0 rounded-b-none bg-background" 
                  disabled={uploadingFiles || isLoadingTemplates}
                />
                
                {/* Controls Row */}
                <div className="flex items-center justify-between px-3 py-2">
                  {/* Left: Attachment + Web Search */}
                  <div className="flex items-center gap-1">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => fileInputRef.current?.click()} 
                            disabled={isLoading || uploadingFiles} 
                            className="h-8 w-8 p-0 hover:bg-accent"
                          >
                            <Paperclip className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Attach files</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                    
                    {/* Web Search Toggle */}
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button 
                            variant={webSearchEnabled ? "default" : "ghost"}
                            size="sm" 
                            onClick={() => setWebSearchEnabled(!webSearchEnabled)} 
                            disabled={isLoading || uploadingFiles}
                            className={`h-8 px-2 gap-1 ${webSearchEnabled ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}
                          >
                            <Globe className="h-4 w-4" />
                            {webSearchEnabled && <span className="text-xs">Search</span>}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {webSearchEnabled ? 'Web search enabled' : 'Enable web search'}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                  
                  {/* Right: Prompt Template + Model + Send */}
                  <div className="flex items-center gap-2">
                    <Select
                      value={selectedTemplateId}
                      onValueChange={handleTemplateChange}
                      disabled={isLoadingTemplates || isLoading}
                    >
                      <SelectTrigger className="h-8 w-auto min-w-[120px] text-xs bg-background">
                        <SelectValue placeholder="Model" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover z-50">
                        {templates.map((template) => (
                          <SelectItem key={template.id} value={template.id} className="text-xs">
                            {template.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <Select
                      value={selectedChatModel}
                      onValueChange={setSelectedChatModel}
                      disabled={isLoading || uploadingFiles}
                    >
                      <SelectTrigger className="h-8 w-auto min-w-[170px] text-xs bg-background">
                        <SelectValue placeholder="AI Model" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover z-50">
                        {AVAILABLE_CHAT_MODELS.map((modelName) => (
                          <SelectItem key={modelName} value={modelName} className="text-xs">
                            {modelName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    
                    <Button 
                      onClick={handleSendMessage} 
                      disabled={isLoading || uploadingFiles || !input.trim() && selectedFiles.length === 0 || isLoadingTemplates} 
                      size="sm" 
                      className="h-8 px-3"
                    >
                      {isLoading || uploadingFiles ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Hidden File Input */}
              <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*,.pdf,.doc,.docx,.txt" />
            </div>
          </div>
        </>
      )}
        </div>
  );

  return (
    <div className="h-screen flex bg-background overflow-hidden">
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {!isDocumentPanelOpen && !isHighlightDrawerOpen && (
          <div className="absolute right-4 top-4 z-[70]">
            <Button
              variant="outline"
              size="sm"
              className="bg-background/90 shadow-sm backdrop-blur"
              onClick={toggleHistoryPanel}
            >
              {isHistoryPanelOpen ? "Close" : "History"}
            </Button>
          </div>
        )}

        <div
          className={cn(
            "absolute right-0 top-0 h-full z-[80] transition-transform duration-200 ease-out",
            isHistoryPanelOpen
              ? "translate-x-0 pointer-events-auto"
              : "translate-x-full pointer-events-none"
          )}
        >
          <ConversationHistoryPanel
            conversationId={conversationId}
            sortedConversationHistory={sortedConversationHistory}
            isLoadingConversationHistory={isLoadingConversationHistory}
            isStarred={isStarred}
            onLoadConversation={loadConversation}
            onToggleStar={toggleStar}
            onDeleteConversation={deleteConversation}
            onRenameConversation={handleRenameConversation}
            className="w-72 border-l border-border shadow-xl"
          />
        </div>

        {isHistoryPanelOpen && (
          <div
            className="absolute inset-0 z-[75]"
            onClick={() => setIsHistoryPanelOpen(false)}
            aria-hidden="true"
          />
        )}

        {isDocumentPanelOpen ? (
          <ResizablePanelGroup direction="horizontal" className="flex-1 min-h-0">
            <ResizablePanel defaultSize={55} minSize={35} className="min-w-0">
              {chatArea}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={45} minSize={30} className="min-w-0">
              <div className="h-full flex flex-col border-l border-border min-w-0">
                <DocumentTabs
                  tabs={openTabs}
                  activeTabId={activeTabId}
                  onTabClick={setActiveTab}
                  onTabClose={closeDocumentTab}
                />
                {activeTabId && (
                  <div className="flex-1 overflow-hidden">
                    <DocumentViewerPanel docId={activeTabId} />
                  </div>
                )}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          <div className="flex-1 min-w-0">
            {chatArea}
          </div>
        )}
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

      {/* Text Selection Tooltip for Highlighting */}
      {selectionPosition && selectedText && (
        <TextSelectionTooltip
          selectedText={selectedText}
          position={selectionPosition}
          onHighlight={handleOpenHighlightDrawer}
          onDismiss={handleDismissTooltip}
        />
      )}

      {/* Highlight Drawer */}
      <HighlightDrawer
        open={isHighlightDrawerOpen}
        onOpenChange={(open) => {
          setIsHighlightDrawerOpen(open);
          if (!open) {
            // Clear stable payload states when drawer closes
            setTextToHighlight("");
            setMessageIdToHighlight(null);
            setEditingHighlightId(null);
          }
        }}
        selectedText={textToHighlight}
        documentId={`conversation:${conversationId}`}
        conversationId={conversationId}
        messageId={messageIdToHighlight || undefined}
        editingHighlightId={editingHighlightId}
      />
    </div>
  );
}

import { useState, useEffect, useRef, useCallback, useLayoutEffect, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { SubmitIdeaDialog } from "@/components/ideas/SubmitIdeaDialog";
import { Send, Bot, User, Loader2, X, Plus, Paperclip, FileText, Image as ImageIcon, File, Download, ThumbsUp, ThumbsDown, RefreshCw, MoreVertical, Pin, PinOff, Trash2, ExternalLink, ChevronDown, ChevronLeft, ChevronRight, Globe, Share2, CopyPlus, Info, Search, Square, Check, Pencil, AlertCircle } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatDistanceToNow, isToday, isYesterday, format, differenceInDays } from "date-fns";
import { formatConversationTime as formatConversationTimeUtil } from "@/utils/dateUtils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useAuth } from "../../contexts/AuthContext";
import { useStarredConversations } from "../../contexts/StarredConversationsContext";
import { api } from "../../lib/api";
import { env } from "@/lib/env";
import { researchFetch } from "@/lib/apiAuth";
import type { APISource, PromptTemplate } from "../../types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import rehypeStripUnsafeHtml from "@/utils/rehypeStripUnsafeHtml";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentOf } from "@/utils/nonCurrent";
import { rehypeStripChatTracking, stripTrackingFromHtml } from "@/utils/chatTracking";
import { useSearchParams, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { DocumentContextBanner } from "@/components/DocumentContextBanner";
import { useDocument } from "@/hooks/useDocument";
import { normalizeInternalLinks, normalizeLinksInHTML } from "@/utils/linkTransform";
import { useMclDocsForMessages } from "@/hooks/useMclRefDocs";
import { linkMclReferences, splitStoppedAnswer } from "@/utils/mclReferences";
import { ChatSearch, type ChatSearchHandle } from "@/components/chat/ChatSearch";
import { FIND_SHORTCUT_LABEL } from "@/hooks/useChatSearch";
import { AG_HISTORICAL_CHAT_NOTE, AG_OPINION_CHAT_NOTE, agOpinionNoticesByMessage } from "@/constants/agOpinions";
import {
  CHAT_PROSE_CLASSES,
  isUploadedFileUrl,
  labelForStorageUrl,
  storageFileTab,
  sanitizeChatMarkdown,
} from "@/utils/chatMarkdown";
import { ChatWelcomeScreen } from "@/components/chat/new-ui/ChatWelcomeScreen";
import { StandardChatInput, StandardChatInputRef } from "@/components/chat/StandardChatInput";
import { useProfile } from "@/hooks/useProfile";
import { ConversationHistoryPanel, type BulkDeleteRequest } from "@/components/chat/ConversationHistoryPanel";
import { useDocumentTabs, type DocumentTab, type OpenReaderDocument } from "@/components/feed/useDocumentTabs";
import { DocumentViewerPanel } from "@/components/feed/DocumentViewerPanel";
import { ChatFileViewerPanel } from "@/components/feed/ChatFileViewerPanel";
import { cn } from "@/lib/utils";
import { HighlightDrawer } from "@/components/highlights/HighlightDrawer";
import { useHighlights } from "@/contexts/HighlightsContext";
import { ChatHighlightedContent } from "@/components/highlights/ChatHighlightedContent";
import { StreamingStatus } from "@/components/chat/StreamingStatus";
import { markdownTables } from "@/components/chat/markdownTables";
import { SaveLinkButton, SaveLinkDialog, type SaveLinkRequest } from "@/components/chat/SaveLinkButton";
import { ThinkingGridLoader } from "@/components/chat/ThinkingGridLoader";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { CopyMessageButton } from "@/components/chat/CopyMessageButton";
import { sourceDateLabel } from "@/utils/sourceDate";
import { originalUrlForChatSource } from "@/utils/originalSource";
import { referenceLinks, referencesHtml } from "@/utils/chatReferences";
import { isSameLink, isSaveableLink } from "@/utils/savedLinks";
import { addStreamStep, showsStepUnderText } from "@/utils/streamStatus";
import { savedAnswerForRetry } from "@/utils/savedAnswerForRetry";
import { CHAT_ERROR_FALLBACK, endUnfinishedAnswer, failStreamingMessage } from "@/utils/unfinishedAnswer";

/** The text of a markdown node, its formatted parts (emphasis, code) included. */
type HastNode = { type: string; value?: string; children?: HastNode[] };
const hastText = (node: HastNode | undefined): string =>
  !node ? '' : node.type === 'text' ? node.value ?? '' : (node.children ?? []).map(hastText).join('');

// Made once: an inline `table` override would rebuild every table on each render (PIP-290).
const CHAT_PAGE_TABLES = markdownTables("min-w-full border-collapse border border-border");

// Utility functions for parsing content
const parseReferences = (content: string) => {
  // The links stay in the answer as well: copying the answer needs them to
  // keep its citations as hyperlinks and footnotes (PIP-1399).
  return {
    content,
    references: referencesHtml(content)
  };
};
// A finished answer carries the same fields as one reopened from history
// (loadConversationFromAPI): the links it cites as References and the documents
// the search returned as Sources (PIP-1418).
const finalAnswerFields = (data: { answer: string; references?: string | null; sources?: unknown[] }) => ({
  answer: data.answer,
  content: data.answer,
  // The agentic stream's final frame sends `references: ""`, so the References
  // list comes from the answer's own links, escaped by referencesHtml. The
  // fallback is for a stream that sends its own list.
  references: parseReferences(data.answer).references || data.references || null,
  sources: data.sources || [],
});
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
  /** The reader stopped this answer before it finished; `content` is the part they saw. */
  stopped?: boolean;
  /** Client-only: the request failed; `content` is the part that arrived and `errorText` says why (PIP-1642). */
  failed?: boolean;
  errorText?: string;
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
    stopped?: boolean;
  }>;
  currentVersionIndex?: number;

  /** Client-only: time from request until first streamed answer token (ms). */
  timeToFirstTokenMs?: number;
  /** Client-only: when we started waiting for stream (ms since epoch). */
  streamStartMs?: number;
  /** Client-only: the steps the backend reported while this answer was on its way (PIP-425). */
  streamSteps?: readonly string[];
  /** Client-only: how long the streamed text was when the last step arrived (see showsStepUnderText). */
  streamStepTextLength?: number;
}

/** A streaming answer the reader stopped: keep what arrived and mark it. */
function stopStreamingMessage(msg: Message): Message {
  if (!msg.isStreaming) return msg;
  const partial = msg.streamingAnswer ?? msg.content;
  // Its own links, as on a finished answer, else the list the stream sent.
  const references = referencesHtml(partial) || msg.streamingReferences || null;
  const currentIdx = msg.currentVersionIndex ?? 0;
  return {
    ...msg,
    content: partial,
    references,
    streamingAnswer: undefined,
    isStreaming: false,
    stopped: true,
    ...(msg.versions
      ? { versions: msg.versions.map((v, i) => (i === currentIdx ? { ...v, references, stopped: true } : v)) }
      : {}),
  };
}

/** A file uploaded to this app, as opposed to a file or page on another website. */
const isUploadedFile = (url: string | undefined) => isUploadedFileUrl(url, env.VITE_SUPABASE_URL);

// A chat page opened again mid-answer has no stream attached (PIP-1665).
const CHAT_INTERRUPTED_TEXT =
  'This answer stopped updating when you left the chat or opened it in another tab. Try again to show it if it has finished, or to ask again.';
// When a chat opened again mid-answer looks for that answer on the server:
// right away, then while a long answer may still be finishing (about a minute).
const AWAITED_ANSWER_CHECK_DELAYS_MS = [0, 5_000, 10_000, 15_000, 30_000];

/** A failed answer the server saved after all, shown as if it had arrived (PIP-1642). */
const withSavedAnswer = (msg: Message, answer: { content: string; sources?: unknown[] }): Message => ({
  ...msg,
  ...finalAnswerFields({ answer: answer.content, sources: answer.sources }),
  streamingAnswer: undefined,
  isStreaming: false,
  failed: false,
  errorText: undefined,
});

type ConversationHistoryItem = {
  id: string;
  title: string;
  date: string;
  templateName?: string;
  messages: Message[];
  pinned?: boolean;
  external_conversation_id?: string;
};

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

const DOCUMENT_ID_RE = /^[0-9a-f]{24}$/i;
const DOCUMENT_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function regulationPathForSource(source: { id?: string; url?: string; document_url?: string }): string | undefined {
  const explicit = source.document_url || source.url;
  if (explicit) return explicit;
  const id = source.id || "";
  if (DOCUMENT_ID_RE.test(id) || DOCUMENT_UUID_RE.test(id)) {
    return `/regulation/${id}`;
  }
  return undefined;
}

function sourceSnippetText(content: unknown): string {
  return String(content ?? "").replace(/\*\*/g, "");
}

// File tabs carry a signed URL, which goes stale and must never be restored from a
// snapshot (unlike regulation tabs, which only store an id and refetch their content).
// Re-clicking the citation reopens the tab with a fresh URL instead.
const deserializeSnapshotTabs = (rawTabs: unknown): DocumentTab[] => {
  if (!Array.isArray(rawTabs)) return [];
  return rawTabs.filter((tab): tab is DocumentTab => {
    if (!tab || typeof tab !== "object") return false;
    const candidate = tab as Record<string, unknown>;
    if (typeof candidate.id !== "string" || typeof candidate.title !== "string") return false;
    if (candidate.kind === "file") return false;
    return typeof candidate.regulationId === "string";
  });
};

export default function ChatPage() {
  const {
    user
  } = useAuth();
  const { data: profile } = useProfile(user?.id);
  const { toggleStar, isStarred, refreshStarred } = useStarredConversations();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<Message[]>([]);
  // For checks that run after a delay and must see the messages as they are then.
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  // An answer this page was opened again in the middle of (PIP-1665).
  const [awaitedAnswer, setAwaitedAnswer] = useState<{ messageId: string; conversationId: string } | null>(null);
  const agNotices = useMemo(() => agOpinionNoticesByMessage(messages), [messages]);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isSharedView, setIsSharedView] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(false);
  const [isLoadingConversation, setIsLoadingConversation] = useState(false);
  const [isLoadingConversationHistory, setIsLoadingConversationHistory] = useState(false);
  const [isLoadingMoreConversationHistory, setIsLoadingMoreConversationHistory] = useState(false);
  const [conversationHistoryCursor, setConversationHistoryCursor] = useState<string | null>(null);
  const [hasMoreConversationHistory, setHasMoreConversationHistory] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeletingHistory, setIsDeletingHistory] = useState(false);
  const [docId, setDocId] = useState<string | null>(null);
  const [docSectionNumber, setDocSectionNumber] = useState<string | null>(null);
  const [showDocBanner, setShowDocBanner] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatInputRef = useRef<StandardChatInputRef>(null);
  // The request that is streaming an answer right now, so Stop can end it.
  const streamAbortRef = useRef<AbortController | null>(null);
  const beginStream = () => {
    const controller = new AbortController();
    streamAbortRef.current = controller;
    return controller;
  };
  const endStream = (controller: AbortController) => {
    if (streamAbortRef.current === controller) streamAbortRef.current = null;
  };
  // Shows what the backend is doing while the answer is on its way (PIP-425).
  const showStreamStep = (messageId: string, status: string) => {
    setMessages(prev => prev.map(msg => {
      if (msg.id !== messageId || !msg.isStreaming) return msg;
      return {
        ...msg,
        streamSteps: addStreamStep(msg.streamSteps, status),
        streamStepTextLength: (msg.streamingAnswer ?? "").length,
      };
    }));
  };
  // A request the reader left (New Chat, another conversation) keeps running and
  // may finish while a newer one is streaming; only the current request may end
  // the loading state, or the newer answer would lose its Stop button.
  const endLoading = (controller: AbortController) => {
    if (streamAbortRef.current === controller) setIsLoading(false);
  };
  const [showScrollButton, setShowScrollButton] = useState(false);
  // Track whether we've scrolled to position the current streaming AI message
  const hasScrolledToCurrentMessageRef = useRef<string | null>(null);
  const chatScrollTopRef = useRef(0);

  // Fetch document data when docId is present
  const { data: documentData } = useDocument(docId || undefined);

  // The statute record for each MCL section the answers name, so plain-text
  // references become links and a link that opens another document is repointed
  // (PIP-1420).
  const mclDocs = useMclDocsForMessages(messages);

  // Store active conversation in sessionStorage for persistence across navigation
  useEffect(() => {
    if (conversationId && conversationId !== '') {
      sessionStorage.setItem('activeConversationId', conversationId);
    }
  }, [conversationId]);

  // Conversation history state
  const [conversationHistory, setConversationHistory] = useState<ConversationHistoryItem[]>([]);

  // Typing animation state

  // Typing animation state

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [conversationFiles, setConversationFiles] = useState<FileAttachment[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Web search toggle state
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [reasoningEnabled, setReasoningEnabled] = useState(false);

  const [isHighlightDrawerOpen, setIsHighlightDrawerOpen] = useState(false);
  // Stable payload states for the drawer (prevents race condition)
  const [textToHighlight, setTextToHighlight] = useState("");
  const [messageIdToHighlight, setMessageIdToHighlight] = useState<string | null>(null);
  const [editingHighlightId, setEditingHighlightId] = useState<string | null>(null);
  const { highlights } = useHighlights();
  // The link being saved to a project from an answer (PIP-660). Held here, not in
  // each link's button: the answer's links are rebuilt on every render.
  const [saveLinkTarget, setSaveLinkTarget] = useState<SaveLinkRequest | null>(null);
  // Focus chat input when loading completes (for active chat view)
  useEffect(() => {
    if (!uploadingFiles && chatInputRef.current && messages.length > 0) {
      chatInputRef.current.focus();
    }
  }, [uploadingFiles, messages.length]);

  // Conversation title state
  const [conversationTitle, setConversationTitle] = useState("New conversation");
  const [isEditingConversationTitle, setIsEditingConversationTitle] = useState(false);
  const [conversationTitleDraft, setConversationTitleDraft] = useState("");

  // Chat history drawer state
  const [isHistoryPanelOpen, setIsHistoryPanelOpen] = useState(false);

  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const {
    toast
  } = useToast();
  
  // Open document tabs in the full-page reader.
  const { openTabs, activeTabId, openTab, stepTab, closeAllTabs, setActiveTab, readerScroll } = useDocumentTabs();
  const isDocumentPanelOpen = openTabs.length > 0;
  const activeTab = openTabs.find(tab => tab.id === activeTabId) ?? null;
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

      const savedMessages = Array.isArray(parsedSnapshot.messages)
        ? parsedSnapshot.messages
            .map((message) => deserializeSnapshotMessage(message))
            .filter((message): message is Message => message !== null)
        : [];
      // The snapshot was taken mid-answer (the page remounted, or a second tab
      // copied it). That stream belongs to the old page, so this one must not
      // spin forever waiting for it (PIP-1665).
      const parsedMessages = savedMessages.map((message) =>
        message.isStreaming ? endUnfinishedAnswer(message, CHAT_INTERRUPTED_TEXT) : message
      );
      const parsedTabs = deserializeSnapshotTabs(parsedSnapshot.openTabs);
      // Saved back as corrected now: the save below is skipped while restoring, so a
      // later visit would roll back (and show its toast) all over again.
      if (savedMessages.some((message) => message.isStreaming)) {
        sessionStorage.setItem(snapshotStorageKey, JSON.stringify({ ...parsedSnapshot, messages: parsedMessages }));
      }

      isRestoringSnapshotRef.current = true;

      if (parsedMessages.length > 0) {
        setMessages(parsedMessages);
      }
      const interrupted = parsedMessages[parsedMessages.length - 1];
      const wasStreaming = savedMessages[savedMessages.length - 1]?.isStreaming === true;
      // The server may save that answer still: look for it (see below). Also when this
      // copy already holds the notice: the page saved it after an earlier restore.
      if (
        parsedConversationId &&
        interrupted?.failed &&
        (wasStreaming || interrupted.errorText === CHAT_INTERRUPTED_TEXT)
      ) {
        setAwaitedAnswer({ messageId: interrupted.id, conversationId: parsedConversationId });
      } else if (wasStreaming && !interrupted.failed) {
        // A regenerate went back to the answer before it: say why the new one is gone.
        toast({
          title: "Regenerate was interrupted",
          description:
            "The chat was opened again before the new answer arrived, so the earlier one is shown. The new one may still be saved: reopen this chat from History to see it.",
        });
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
  }, [user?.id, searchParams, openTab, setActiveTab, snapshotStorageKey, toast]);

  // The answer a chat opened again mid-answer was waiting for (PIP-1665). The
  // old page's request may still be running, so look for the saved answer a few
  // times. It stops once the notice is no longer the last message (Try again, a
  // new question, another chat) or the page closes.
  useEffect(() => {
    if (!awaitedAnswer || !user?.id) return;
    const { messageId, conversationId: awaitedConversationId } = awaitedAnswer;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const check = async (attempt: number) => {
      const screen = messagesRef.current;
      const index = screen.length - 1;
      if (cancelled || screen[index]?.id !== messageId || !screen[index].failed) return;
      try {
        const saved = await api.getConversation(user.id, awaitedConversationId);
        const answer = savedAnswerForRetry(saved?.messages ?? [], screen, index);
        if (answer) {
          if (!cancelled) {
            setMessages(prev => prev.map(msg =>
              msg.id === messageId && msg.failed ? withSavedAnswer(msg, answer) : msg
            ));
          }
          return;
        }
      } catch (error) {
        console.warn("[ChatPage] Could not check for a saved answer:", error);
      }
      const next = attempt + 1;
      if (!cancelled && next < AWAITED_ANSWER_CHECK_DELAYS_MS.length) {
        timer = setTimeout(() => check(next), AWAITED_ANSWER_CHECK_DELAYS_MS[next]);
      }
    };

    timer = setTimeout(() => check(0), AWAITED_ANSWER_CHECK_DELAYS_MS[0]);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [awaitedAnswer, user?.id]);

  const resetToNewChat = useCallback(() => {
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
    setWebSearchEnabled(true);

    closeAllTabs();

    sessionStorage.removeItem("forceNewChat");
    sessionStorage.removeItem("activeConversationId");
    sessionStorage.removeItem(snapshotStorageKey);

    navigate("/chat", { replace: true });
  }, [closeAllTabs, navigate, snapshotStorageKey]);

  useEffect(() => {
    const isForcedNewChat =
      searchParams.get("new") === "1" || sessionStorage.getItem("forceNewChat") === "1";
    if (!isForcedNewChat) return;
    resetToNewChat();
  }, [searchParams, resetToNewChat]);

  useEffect(() => {
    if (!user?.id) return;
    if (!hasHydratedSnapshotRef.current || isRestoringSnapshotRef.current) return;

    // File tabs carry a signed URL that goes stale, so they're excluded from the
    // snapshot entirely (see deserializeSnapshotTabs).
    const persistableTabs = openTabs.filter((tab) => tab.kind !== 'file');
    const snapshot: ChatPageSnapshot = {
      messages,
      conversationId,
      conversationTitle,
      openTabs: persistableTabs,
      activeTabId: persistableTabs.some((tab) => tab.id === activeTabId) ? activeTabId : null,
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

  // An uploaded file opens in the reader wherever an answer links it, with a
  // modifier key held too, so a click does not put its signed address in a
  // browser tab. False for any other link, which is left alone.
  const openUploadedFile = (event: React.MouseEvent, href: string): boolean => {
    const tab = storageFileTab(href, env.VITE_SUPABASE_URL);
    if (!tab) return false;
    event.preventDefault();
    event.stopPropagation();
    openDocumentTab(tab);
    return true;
  };

  // A statute cited inside the document being read opens as a tab beside it (PIP-1381).
  const openReaderDocument = useCallback<OpenReaderDocument>(
    ({ id, title }) => openDocumentTab({ id, title, regulationId: title }),
    [openDocumentTab]
  );

  const closeAllDocumentTabs = useCallback(() => {
    captureChatScrollPosition();
    closeAllTabs();
  }, [captureChatScrollPosition, closeAllTabs]);

  useLayoutEffect(() => {
    const container = chatContainerRef.current;
    if (!container) return;

    // The container is `scroll-smooth`; jump straight back instead of animating
    // up from the top of the rebuilt container.
    const previousBehavior = container.style.scrollBehavior;
    container.style.scrollBehavior = "auto";
    container.scrollTop = chatScrollTopRef.current;
    container.style.scrollBehavior = previousBehavior;
  }, [isDocumentPanelOpen]);

  // Attach scroll listener. Opening or closing the document panel moves the chat
  // into a different parent, which rebuilds the scroll container, so re-attach.
  useEffect(() => {
    const container = chatContainerRef.current;
    if (container) {
      container.addEventListener('scroll', handleScroll);
      return () => container.removeEventListener('scroll', handleScroll);
    }
  }, [handleScroll, isDocumentPanelOpen]);

  // Determine if we should show the welcome screen
  // Don't show welcome screen when loading a conversation from URL parameter
  const conversationParam = searchParams.get('conversation');
  const showWelcomeScreen = messages.length === 0 && !conversationParam && !isLoadingConversation;

  // Find in conversation (PIP-1419). The pane is the chat column; state rather
  // than a ref so the search follows it when the side viewer opens and the
  // column is rebuilt. The search state lives in <ChatSearch> so typing does not
  // re-render every answer on this page.
  const [chatPane, setChatPane] = useState<HTMLDivElement | null>(null);
  const chatSearchRef = useRef<ChatSearchHandle>(null);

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

  const normalizeConversationHistoryPage = (
    rawConversations: any[],
    dbRecords: Array<{ external_conversation_id: string | null; pinned: boolean | null; title: string | null }>
  ): ConversationHistoryItem[] => {
    const dbLookup = new Map(
      dbRecords
        .filter((record) => !!record.external_conversation_id)
        .map((record) => [record.external_conversation_id as string, record])
    );

    return rawConversations.map((conv: any) => {
      const dbRecord = dbLookup.get(conv.conversation_id);
      return {
        id: conv.conversation_id,
        title: dbRecord?.title || (conv.last_message_preview?.slice(0, 50) + "...") || "New Conversation",
        date: conv.last_updated,
        templateName: conv.template_name,
        messages: [],
        pinned: dbRecord?.pinned || false,
        external_conversation_id: conv.conversation_id,
      };
    });
  };

  const mergeConversationHistory = (
    existing: ConversationHistoryItem[],
    incoming: ConversationHistoryItem[]
  ): ConversationHistoryItem[] => {
    const merged = [...existing];
    const seen = new Set(existing.map((conversation) => conversation.id));

    for (const conversation of incoming) {
      if (!seen.has(conversation.id)) {
        merged.push(conversation);
        seen.add(conversation.id);
      }
    }

    return merged;
  };

  // Load conversation history from API
  useEffect(() => {
    const loadConversationHistory = async () => {
      if (!user?.id) {
        setIsLoadingConversationHistory(false);
        setHasMoreConversationHistory(false);
        setConversationHistoryCursor(null);
        return;
      }
      
      setIsLoadingConversationHistory(true);
      try {
        console.log('[ChatPage] Loading conversation history for user:', user.id);
        const [response, starredResult] = await Promise.all([
          api.getUserConversations(user.id, undefined, undefined, 50),
          supabase
            .from('agent_conversations')
            .select('external_conversation_id, pinned, conversation_url, title, updated_at')
            .eq('user_id', user.id)
            .eq('pinned', true),
        ]);

        const apiConversations = response.conversations ?? [];
        const conversationIds = apiConversations.map((conversation) => conversation.conversation_id);
        const { data: chatHistoryData } = conversationIds.length > 0
          ? await supabase
              .from('agent_conversations')
              .select('external_conversation_id, pinned, conversation_url, title')
              .in('external_conversation_id', conversationIds)
              .eq('user_id', user.id)
          : { data: [] as any[] };

        let updatedConversations = normalizeConversationHistoryPage(
          apiConversations,
          chatHistoryData || []
        );
        const starredFromDb = starredResult.data || [];

        if (starredFromDb.length > 0) {
          const existingIds = new Set(updatedConversations.map((conversation) => conversation.id));
          const missingStarred = starredFromDb
            .filter((starredConversation) =>
              starredConversation.external_conversation_id &&
              !existingIds.has(starredConversation.external_conversation_id)
            )
            .map((starredConversation) => ({
              id: starredConversation.external_conversation_id!,
              title: starredConversation.title || 'Untitled Conversation',
              date: starredConversation.updated_at || new Date().toISOString(),
              templateName: undefined,
              messages: [],
              pinned: true,
              external_conversation_id: starredConversation.external_conversation_id!,
            }));

          updatedConversations = [...updatedConversations, ...missingStarred];
        }

        setConversationHistory(updatedConversations);
        setConversationHistoryCursor(response.pagination?.next_cursor ?? null);
        setHasMoreConversationHistory(Boolean(response.pagination?.has_more));
      } catch (error) {
        console.error('[ChatPage] Error loading conversation history:', error);
        setConversationHistory([]);
        setConversationHistoryCursor(null);
        setHasMoreConversationHistory(false);
      } finally {
        console.log('[ChatPage] Finished loading conversation history');
        setIsLoadingConversationHistory(false);
      }
    };
    loadConversationHistory();
  }, [user?.id]);

  useEffect(() => {
    if (!conversationId || isEditingConversationTitle || isSharedView) return;
    const activeConversation = conversationHistory.find(
      (conversation) => conversation.id === conversationId
    );
    if (activeConversation?.title) setConversationTitle(activeConversation.title);
  }, [conversationId, conversationHistory, isEditingConversationTitle, isSharedView]);

  const loadMoreConversationHistory = useCallback(async () => {
    if (!user?.id || !hasMoreConversationHistory || !conversationHistoryCursor || isLoadingMoreConversationHistory) {
      return;
    }

    setIsLoadingMoreConversationHistory(true);
    try {
      const response = await api.getUserConversations(
        user.id,
        undefined,
        undefined,
        50,
        conversationHistoryCursor
      );
      const apiConversations = response.conversations ?? [];
      const conversationIds = apiConversations.map((conversation) => conversation.conversation_id);
      const { data: chatHistoryData } = conversationIds.length > 0
        ? await supabase
            .from('agent_conversations')
            .select('external_conversation_id, pinned, conversation_url, title')
            .in('external_conversation_id', conversationIds)
            .eq('user_id', user.id)
        : { data: [] as any[] };

      const normalizedConversations = normalizeConversationHistoryPage(
        apiConversations,
        chatHistoryData || []
      );

      setConversationHistory((currentHistory) =>
        mergeConversationHistory(currentHistory, normalizedConversations)
      );
      setConversationHistoryCursor(response.pagination?.next_cursor ?? null);
      setHasMoreConversationHistory(Boolean(response.pagination?.has_more));
    } catch (error) {
      console.error('[ChatPage] Error loading more conversation history:', error);
    } finally {
      setIsLoadingMoreConversationHistory(false);
    }
  }, [
    user?.id,
    hasMoreConversationHistory,
    conversationHistoryCursor,
    isLoadingMoreConversationHistory,
    normalizeConversationHistoryPage,
    mergeConversationHistory,
  ]);

  // Load sources and templates on component mount
  useEffect(() => {
    const loadData = async () => {
      try {
        const [sourcesData, templatesResponse] = await Promise.all([
          api.getSources(),
          api.getPromptTemplates(),
        ]);

        setSources(sourcesData);
        setTemplates(templatesResponse.templates);
        
        // Set the active template as default
        const activeTemplate = templatesResponse.templates.find(t => t.is_active);
        if (activeTemplate) {
          setSelectedTemplateId(activeTemplate.id);
        } else if (templatesResponse.templates.length > 0) {
          setSelectedTemplateId(templatesResponse.templates[0].id);
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setIsLoadingSources(false);
        setIsLoadingTemplates(false);
      }
    };
    loadData();
  }, []);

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
      setIsSharedView(false);
      loadConversationFromAPI(conversationParam);
    }

    // Handle doc_id parameter first - set it before sending message
    if (docIdParam) {
      console.log('Document ID from URL:', docIdParam);
      setDocId(docIdParam);
      
      // Fetch document data to get section number
      const fetchDocumentData = async () => {
        try {
          const response = await researchFetch(`${env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app"}/documents/${docIdParam}`);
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

          const controller = beginStream();

          // Remove the message parameter from URL to prevent re-sending, but keep conversation context
          // Use window.history.replaceState to avoid triggering useEffect
          const clearAutoSendUrl = (convId?: string) => {
            const newSearchParams = new URLSearchParams(window.location.search);
            newSearchParams.delete('message');
            newSearchParams.delete('from');

            if (convId) {
              newSearchParams.set('conversation', convId);
            }

            const newUrl = newSearchParams.toString()
              ? `/chat?${newSearchParams.toString()}`
              : '/chat';
            window.history.replaceState({}, '', newUrl);
          };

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
                reasoningEnabled, // Pass thinking toggle state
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
                (status) => showStreamStep(aiMessageId, status),
                (data) => {
                  console.log('Auto-send final data:', data);
                  setMessages(prev => prev.map(msg => {
                    if (msg.id === aiMessageId) {
                      return { 
                        ...msg, 
                        ...finalAnswerFields(data),
                        streamingAnswer: undefined,
                        isStreaming: false 
                      };
                    }
                    return msg;
                  }));
                },
                (data) => {
                  console.log('Auto-send completion:', data);
                  endLoading(controller);
                  
                  // Update conversation ID if returned
                  if (data.conversation_id) {
                    setConversationId(data.conversation_id);
                  }
                  
                  clearAutoSendUrl(data.conversation_id);
                  
                  setTimeout(() => saveConversationToHistory(), 100);
                },
                (error) => {
                  console.error('Auto-send error:', error);
                  setMessages(prev => prev.map(msg =>
                    msg.id === aiMessageId ? failStreamingMessage(msg, error) : msg
                  ));
                  endLoading(controller);
                },
                {
                  mode: "agentic",
                  signal: controller.signal,
                  onAnswerReset: () => {
                    setMessages(prev => prev.map(msg =>
                      msg.id === aiMessageId ? { ...msg, streamingAnswer: '' } : msg
                    ));
                  },
                }
              );
              // Stopped before it finished: no completion arrives to tidy the URL.
              if (controller.signal.aborted) clearAutoSendUrl(currentConversationId);
            }
          } catch (error) {
            console.error('Auto-send streaming error:', error);
            setMessages(prev => prev.map(msg =>
              msg.id === aiMessageId ? failStreamingMessage(msg) : msg
            ));
            endLoading(controller);
          } finally {
            endStream(controller);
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
        const ownerId = conversation.owner_user_id || conversation.user_id;
        const sharedView = Boolean(conversation.is_shared && ownerId && ownerId !== user.id);
        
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
          // An answer the reader stopped is saved with what they had seen.
          ...(msg.role === 'assistant' && msg.stopped === true ? { stopped: true } : {}),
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
        // An answer still streaming in the conversation left behind finishes and is
        // saved, as with New Chat; Stop here must not abort it. Here, not only in
        // loadConversation: a starred link opens a conversation by URL, from `/` too.
        // Only once it has loaded: if it fails, that answer is still on screen.
        streamAbortRef.current = null;
        setIsLoading(false);
        setMessages(convertedMessages);
        setConversationId(conversationId);
        setIsSharedView(sharedView);
        console.log('✅ [loadConversationFromAPI] Successfully loaded conversation');
      } else {
        console.error('❌ [loadConversationFromAPI] No conversation data returned');
        console.log('❌ [loadConversationFromAPI] Response was:', conversation);
        setIsSharedView(false);
        toast({
          title: "Conversation not found",
          description: "This conversation could not be loaded.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error('❌ [loadConversationFromAPI] Error loading conversation:', error);
      console.error('❌ [loadConversationFromAPI] Error details:', JSON.stringify(error, null, 2));
      setIsSharedView(false);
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

  const shareConversation = async () => {
    if (!user?.id || !conversationId) return;
    const convUrl = `${window.location.origin}/chat?conversation=${conversationId}`;

    // Copy immediately, synchronously with the click, so the browser's
    // transient user-activation window (required by the Clipboard API)
    // hasn't lapsed. Awaiting network calls first delays or stalls the
    // write in some browsers (observed in Microsoft Edge).
    try {
      await navigator.clipboard.writeText(convUrl);
      toast({ title: "Link copied", description: "Any logged-in user with this link can view the conversation." });
    } catch {
      toast({ title: "Failed to copy link", variant: "destructive" });
      return;
    }

    try {
      await api.shareConversation(user.id, conversationId);
      await supabase.from('agent_conversations').upsert({
        user_id: user.id,
        external_conversation_id: conversationId,
        conversation_url: convUrl,
        title: conversationTitle || 'Untitled Conversation',
        is_shared: true,
      }, { onConflict: 'user_id,external_conversation_id' });
    } catch {
      toast({ title: "Failed to share", description: "Link was copied, but marking the conversation as shared failed.", variant: "destructive" });
    }
  };

  const copySharedConversation = async () => {
    if (!user?.id || !conversationId) return;
    try {
      // Find the original conversation record in Supabase
      const { data: original } = await supabase
        .from('agent_conversations')
        .select('id, title')
        .eq('external_conversation_id', conversationId)
        .eq('is_shared', true)
        .single();
      if (!original) throw new Error('Conversation not found');

      // Create a new conversation for the current user
      const newExternalId = crypto.randomUUID();
      const { data: newConv, error: convError } = await supabase
        .from('agent_conversations')
        .insert({
          user_id: user.id,
          external_conversation_id: newExternalId,
          conversation_url: `${window.location.origin}/chat?conversation=${newExternalId}`,
          title: `Copy of ${original.title || 'Conversation'}`,
          is_shared: false,
        })
        .select('id')
        .single();
      if (convError || !newConv) throw convError;

      // Copy all messages
      const { data: srcMessages } = await supabase
        .from('agent_messages')
        .select('sender, content, created_at, metadata')
        .eq('conversation_id', original.id)
        .order('created_at', { ascending: true });

      if (srcMessages && srcMessages.length > 0) {
        await supabase.from('agent_messages').insert(
          srcMessages.map((m) => ({
            conversation_id: newConv.id,
            sender: m.sender,
            content: m.content,
            metadata: m.metadata,
          }))
        );
      }

      toast({ title: "Copied to your conversations" });
      navigate(`/chat?conversation=${newExternalId}`);
    } catch {
      toast({ title: "Failed to copy conversation", variant: "destructive" });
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
    setConversationTitle(conversation.title || "Untitled Conversation");
    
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

  const deleteConversationMetadata = async (conversationIds: string[]) => {
    if (!user?.id || conversationIds.length === 0) return;
    await supabase
      .from("agent_conversations")
      .delete()
      .eq("user_id", user.id)
      .in("external_conversation_id", conversationIds);
  };

  const deleteConversation = async (conversationIdToDelete: string) => {
    if (!user?.id) return;
    try {
      await api.deleteConversation(user.id, conversationIdToDelete);
      await supabase
        .from("agent_conversations")
        .delete()
        .eq("user_id", user.id)
        .eq("external_conversation_id", conversationIdToDelete);
      setConversationHistory((current) =>
        current.filter((conversation) => conversation.id !== conversationIdToDelete)
      );
      setDeleteConfirmId(null);
      await refreshStarred();
      if (conversationIdToDelete === conversationId) {
        resetToNewChat();
      }
    } catch (error) {
      console.error("[ChatPage] Failed to delete conversation:", error);
      toast({
        title: "Failed to delete conversation",
        description: "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleBulkDeleteConversations = async ({ conversationIds }: BulkDeleteRequest) => {
    if (!user?.id) return;
    const matchingIds = conversationIds.filter(Boolean);
    if (matchingIds.length === 0) return;

    const shouldResetOpenChat = Boolean(conversationId) && matchingIds.includes(conversationId);

    setIsDeletingHistory(true);
    try {
      await api.deleteConversations(user.id, matchingIds);
      await deleteConversationMetadata(matchingIds);
      setConversationHistory((current) => {
        const removed = new Set(matchingIds);
        return current.filter((conversation) => !removed.has(conversation.id));
      });
      await refreshStarred();
      if (shouldResetOpenChat) {
        resetToNewChat();
      }
    } catch (error) {
      console.error("[ChatPage] Failed to bulk delete conversations:", error);
      toast({
        title: "Failed to delete history",
        description: "Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsDeletingHistory(false);
    }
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
    } = await import('../../lib/supabase');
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

    const controller = beginStream();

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
          reasoningEnabled, // Pass thinking toggle state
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
          (status) => showStreamStep(aiMessageId, status),
          // onFinal
          (data) => {
            console.log('Final data received:', data);
            setMessages(prev => prev.map(msg => {
              if (msg.id === aiMessageId) {
                return { 
                  ...msg, 
                  ...finalAnswerFields(data), // content is the answer, for display
                  streamingAnswer: undefined,
                  isStreaming: false 
                };
              }
              return msg;
            }));
          },
          // onCompletion
          (data) => {
            console.log('Completion data:', data);
            endLoading(controller);
            setTimeout(() => saveConversationToHistory(), 100);
          },
          // onError
          (error) => {
            console.error('Streaming error:', error);
            setMessages(prev => prev.map(msg =>
              msg.id === aiMessageId ? failStreamingMessage(msg, error) : msg
            ));
            endLoading(controller);
          },
          {
            mode: "agentic",
            signal: controller.signal,
            onAnswerReset: () => {
              setMessages(prev => prev.map(msg =>
                msg.id === aiMessageId ? { ...msg, streamingAnswer: '' } : msg
              ));
            },
          }
        );
      } else {
        // Fallback to legacy implementation
        const API_BASE_URL = env.VITE_API_BASE_URL || 'https://mackinac-backend-production.up.railway.app';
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
                  endLoading(controller);
                  setTimeout(() => saveConversationToHistory(), 100);
                } else if (data.type === 'error' || data.error) {
                  // Handle error
                  setMessages(prev => prev.map(msg => msg.id === aiMessageId ? {
                    ...msg,
                    content: data.error || 'An error occurred while processing your message.',
                    isStreaming: false
                  } : msg));
                  endLoading(controller);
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
      setMessages(prev => prev.map(msg => msg.id === aiMessageId ? failStreamingMessage(msg) : msg));
      endLoading(controller);
    } finally {
      endStream(controller);
    }
  };

  // Stop the answer that is streaming: end the request (the backend cancels it
  // when the connection closes), keep what arrived and mark it stopped, and make
  // the chat ready for the next message.
  const handleStopGeneration = () => {
    const controller = streamAbortRef.current;
    if (!controller) return;
    streamAbortRef.current = null;
    controller.abort();
    // Stopped before any answer text arrived: give the question back so it can
    // be edited and resent. Not for a regenerate: that question was answered.
    const streaming = messages[messages.length - 1];
    const question = messages[messages.length - 2];
    if (
      streaming?.isStreaming &&
      (streaming.streamingAnswer ?? streaming.content).trim() === "" &&
      (streaming.versions?.length ?? 0) <= 1 &&
      question?.sender === "user"
    ) {
      setInput(question.content);
    }
    setMessages(prev => prev.map(stopStreamingMessage));
    setIsLoading(false);
    // The backend saved the turn; list the chat as a finished answer would.
    setTimeout(() => saveConversationToHistory(), 100);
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
    setFeedbackOpen(true);
  };
  // Try again on a failed answer (PIP-1642). The server may have finished and
  // saved the answer after this side lost the connection. Show that answer
  // instead of asking again: a second request would store the question twice
  // and pay for a second answer.
  const handleRetryFailedMessage = async (messageId: string) => {
    if (!user || isLoading) return;
    const index = messages.findIndex(m => m.id === messageId);

    if (index > 0 && conversationId) {
      setIsLoading(true);
      try {
        const saved = await api.getConversation(user.id, conversationId);
        const answer = savedAnswerForRetry(saved?.messages ?? [], messages, index);
        if (answer) {
          setMessages(prev => prev.map(msg => msg.id === messageId ? withSavedAnswer(msg, answer) : msg));
          return;
        }
      } catch (error) {
        console.error('Could not check for a saved answer; asking again:', error);
      } finally {
        setIsLoading(false);
      }
    }

    await handleRegenerateMessage(messageId);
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
        // Initialize versions array if it doesn't exist. A failed answer is
        // not a version to page back to: the retry takes its place.
        const versions = msg.versions || (msg.failed ? [] : [{
          id: msg.id,
          content: msg.content,
          answer: msg.answer,
          references: msg.references,
          sources: msg.sources,
          timestamp: msg.timestamp,
          stopped: msg.stopped
        }]);
        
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
          stopped: false,
          failed: false,
          errorText: undefined,
          streamingAnswer: "",
          streamingReferences: "",
          streamStartMs: Date.now(),
          timeToFirstTokenMs: undefined,
          streamSteps: undefined,
          streamStepTextLength: undefined
        };
      }
      return msg;
    }));
    
    setIsLoading(true);

    const controller = beginStream();
    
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
          reasoningEnabled, // Pass thinking toggle state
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
          (status) => showStreamStep(messageId, status),
          // onFinal callback
          (data) => {
            setMessages(prev => prev.map(msg => {
              if (msg.id === messageId) {
                const updatedVersions = [...(msg.versions || [])];
                const currentIdx = msg.currentVersionIndex ?? 0;
                const fields = finalAnswerFields(data);

                updatedVersions[currentIdx] = {
                  ...updatedVersions[currentIdx],
                  ...fields,
                  timestamp: new Date()
                };

                return {
                  ...msg,
                  versions: updatedVersions,
                  ...fields,
                  streamingAnswer: undefined,
                  isStreaming: false 
                };
              }
              return msg;
            }));
          },
          // onCompletion callback
          (data) => {
            console.log('Regeneration complete:', data);
            endLoading(controller);
            setTimeout(() => saveConversationToHistory(), 100);
          },
          // onError callback
          (error) => {
            console.error('Regeneration error:', error);
            setMessages(prev => prev.map(msg => {
              if (msg.id === messageId) {
                return endUnfinishedAnswer(msg, error);
              }
              return msg;
            }));
            // An earlier answer is back on screen; say the new one did not arrive.
            if (!messageToRegenerate.failed) {
              toast({
                title: "Regeneration Failed",
                description: error || CHAT_ERROR_FALLBACK,
                variant: "destructive",
              });
            }
            endLoading(controller);
          },
          {
            mode: "agentic",
            signal: controller.signal,
            onAnswerReset: () => {
              setMessages(prev => prev.map(msg => {
                if (msg.id !== messageId) return msg;
                const updatedVersions = [...(msg.versions || [])];
                const currentIdx = msg.currentVersionIndex ?? 0;
                updatedVersions[currentIdx] = {
                  ...updatedVersions[currentIdx],
                  answer: '',
                  content: '',
                };
                return { ...msg, versions: updatedVersions, content: '', streamingAnswer: '' };
              }));
            },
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
      endLoading(controller);
    } finally {
      endStream(controller);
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
          sources: version.sources,
          stopped: version.stopped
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
          sources: version.sources,
          stopped: version.stopped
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
        const { error } = await supabase
          .from('agent_conversations')
          .upsert({
            user_id: userId,
            external_conversation_id: convId,
            conversation_url: `/chat?conversation=${convId}`,
            title: trimmedTitle,
          }, {
            onConflict: 'user_id,external_conversation_id'
          });
        if (error) throw error;
      }
    } catch (error) {
      console.error('Error saving renamed title to database:', error);
      toast({
        title: "Title changed for this session",
        description: "We couldn't save the new title to chat history.",
        variant: "destructive",
      });
    }
  };

  const saveConversationTitle = () => {
    const nextTitle = conversationTitleDraft.trim();
    setIsEditingConversationTitle(false);
    if (nextTitle && conversationId && nextTitle !== conversationTitle) {
      void handleRenameConversation(conversationId, nextTitle);
    }
  };

  const cancelConversationTitleEdit = () => {
    setIsEditingConversationTitle(false);
    setConversationTitleDraft(conversationTitle);
  };

  // One search button, shown in the page's button group, or inside the chat
  // column while the side viewer or highlight drawer hides that group.
  const searchChatButton = (className: string) => (
    <Button
      variant="outline"
      size="sm"
      className={className}
      onClick={() => chatSearchRef.current?.open()}
      aria-label="Search this chat"
      title={`Search this chat (${FIND_SHORTCUT_LABEL})`}
    >
      <Search className="h-3.5 w-3.5" />
    </Button>
  );

  const chatArea = (
    <div ref={setChatPane} tabIndex={-1} className="relative flex flex-col min-w-0 h-full outline-none">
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
      {showWelcomeScreen ? (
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
          reasoningEnabled={reasoningEnabled}
          onReasoningToggle={() => setReasoningEnabled(!reasoningEnabled)}
        />
      ) : (
        <>
          <div className="flex-1 relative">
            {/* Below the document banner, so it never covers the banner's close button. */}
            <div ref={chatContainerRef} data-chat-scroll className="absolute inset-0 overflow-y-auto bg-background scroll-smooth">
              <div className="max-w-3xl mx-auto p-4 space-y-4">
            {isLoadingConversation && messages.length === 0 && (
              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm text-muted-foreground flex items-center gap-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading conversation history...
              </div>
            )}
            {messages.map(message => <div
              key={message.id} 
              data-message-id={message.id}
              data-copy-scope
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
                  {message.content && <p data-chat-search-text className="text-sm text-foreground">{message.content}</p>}
                  {message.attachments && message.attachments.length > 0 && <DocumentLinkWrapper className={`${message.content ? 'mt-3' : ''}`}>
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
                  </DocumentLinkWrapper>}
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

                {message.isStreaming && !message.content && !message.streamingAnswer ? <StreamingStatus steps={message.streamSteps} startedAt={message.streamStartMs} /> : <ChatHighlightedContent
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
                  <DocumentLinkWrapper className={CHAT_PROSE_CLASSES} data-copy-root data-chat-search-text webLinksInNewTab>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      // The markdown passes through sanitizeChatMarkdown (below, in the
                      // children) BEFORE it is parsed, and that is what keeps raw HTML links
                      // and signed storage URLs out of view: it rewrites a model's <a href>
                      // (well formed or mangled) into a [label](url) link. rehypeRaw does not
                      // do that. It only parses the HTML that is left into elements, so a
                      // leaked <a href="signed-url"> would render as a link whose text is the
                      // raw URL. It stays so that plain formatting in an answer or in a quoted
                      // document (<br>, <sup>, tables) still renders, and rehypeStripUnsafeHtml
                      // then removes what could run code. Keep all three: dropping the sanitizer
                      // because rehypeRaw "handles HTML" brings back PIP-729/PIP-730. The
                      // renderers in ChatMessageBubble and ChatPanel have no rehypeRaw, where an
                      // unsanitized anchor shows as literal text.
                      rehypePlugins={[rehypeRaw, rehypeStripUnsafeHtml, rehypeStripChatTracking]}
                      components={{
                        a: ({node, href, children, ...props}) => {
                          // No conversation id in the href, so "Copy link address" and drag
                          // stay clean; the click below adds it when it navigates (PIP-1399).
                          const transformedHref = normalizeInternalLinks(href || '') ?? '';
                          const isInternal = transformedHref.startsWith('/library') || transformedHref.startsWith('/document') || transformedHref.startsWith('/regulation');
                          // From the markdown node, so `[*Smith v. Jones*](…)` keeps its text.
                          const childText = hastText(node as HastNode | undefined).trim();
                          // An uploaded file's link always shows the filename
                          // derived from the URL itself, never the model's link text —
                          // the model can paraphrase, the URL can't.
                          const linkLabel = isUploadedFile(transformedHref)
                            ? labelForStorageUrl(transformedHref)
                            : children;

                          if (isInternal) {
                            const docInfo = extractDocIdFromUrl(transformedHref);
                            return (
                              <a
                                href={transformedHref}
                                onClick={(e) => {
                                  e.preventDefault();
                                  if (docInfo) {
                                    openDocumentTab({
                                      id: docInfo.docId,
                                      title: childText || docInfo.title,
                                      regulationId: childText || docInfo.title,
                                    });
                                  } else {
                                    const separator = transformedHref.includes('?') ? '&' : '?';
                                    navigate(`${transformedHref}${separator}from=chat&conversation=${conversationId}`);
                                  }
                                }}
                                className="text-primary hover:text-primary/80 underline underline-offset-2"
                                {...props}
                              >
                                {linkLabel}
                              </a>
                            );
                          }

                          if (isUploadedFile(transformedHref)) {
                            return (
                              <a
                                href={transformedHref}
                                onClick={(e) => openUploadedFile(e, transformedHref)}
                                className="text-primary hover:text-primary/80 underline underline-offset-2"
                                {...props}
                              >
                                {linkLabel}
                              </a>
                            );
                          }

                          const link = (
                            <a
                              href={transformedHref}
                              title={transformedHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary hover:text-primary/80 underline underline-offset-2"
                              {...props}
                            >
                              {linkLabel}
                            </a>
                          );
                          // A web page can be saved to a project from here (PIP-660),
                          // once the answer is complete.
                          if (message.isStreaming || !isSaveableLink(transformedHref)) return link;
                          return (
                            <>
                              {link}
                              <SaveLinkButton url={transformedHref} title={childText || transformedHref} onSave={setSaveLinkTarget} />
                            </>
                          );
                        },
                        // A stopped answer is cut off like a streaming one: its table may be partial.
                        table: message.isStreaming || message.stopped || message.failed ? CHAT_PAGE_TABLES.partial : CHAT_PAGE_TABLES.ready,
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
                      {(() => {
                        // A stopped answer is cut off mid-sentence, like a streaming one.
                        const partial = message.isStreaming || message.stopped || message.failed;
                        const answer = sanitizeChatMarkdown(message.streamingAnswer || message.content, {
                          streaming: partial,
                        });
                        // A streaming answer ends mid-text: "MCL 333.22" may be the start of
                        // another section, so it is linked once it finishes. A stopped one
                        // will not finish: everything but its last word is linked.
                        if (message.isStreaming) return answer;
                        if (message.stopped || message.failed) {
                          const [complete, tail] = splitStoppedAnswer(answer);
                          return linkMclReferences(complete, mclDocs) + tail;
                        }
                        return linkMclReferences(answer, mclDocs);
                      })()}
                    </ReactMarkdown>
                  </DocumentLinkWrapper>
                </ChatHighlightedContent>}

                {/* The model wrote a sentence, then went to search: keep showing the step. */}
                {showsStepUnderText(message) && (
                  <div className="mt-2">
                    <StreamingStatus compact steps={message.streamSteps} startedAt={message.streamStartMs} />
                  </div>
                )}

                {message.stopped && (
                  <div role="status" className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Square className="h-3 w-3 fill-current" />
                    <span>Response stopped</span>
                  </div>
                )}

                {/* The request failed: say why and offer a retry (PIP-1642). */}
                {message.failed && (
                  <div role="alert" className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-foreground">
                    <AlertCircle className="h-4 w-4 flex-shrink-0 text-destructive" />
                    <span className="flex-1 min-w-[12rem]">{message.errorText || CHAT_ERROR_FALLBACK}</span>
                    <Button variant="outline" size="sm" onClick={() => handleRetryFailedMessage(message.id)} disabled={isLoading} className="h-8 gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Try again
                    </Button>
                  </div>
                )}
                
                {(message.isStreaming ? message.streamingReferences : message.references) && <details className="mt-3 group">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                    References
                  </summary>
                  <DocumentLinkWrapper className="mt-2 pl-4 border-l-2 border-muted text-xs text-muted-foreground" webLinksInNewTab>
                    {/* Same as Sources below: the href carries no conversation id, so
                        "Copy link address" and drag stay clean, and the click adds it
                        when it navigates (PIP-1399). */}
                    {(() => {
                      const openInAppReference = (e: React.MouseEvent) => {
                        const link = (e.target as HTMLElement).closest('a');
                        const href = link?.getAttribute('href') ?? '';
                        if (openUploadedFile(e, href)) return;
                        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                        if (!link || !href.startsWith('/')) return;
                        e.preventDefault();
                        const title = link.textContent?.trim() || href;
                        const docInfo = extractDocIdFromUrl(href);
                        if (docInfo) {
                          openDocumentTab({ id: docInfo.docId, title, regulationId: title });
                        } else {
                          const separator = href.includes('?') ? '&' : '?';
                          navigate(`${href}${separator}from=chat&conversation=${conversationId}`);
                        }
                      };
                      // A finished answer's References are its own links (referencesHtml),
                      // so they are listed here with Save to project on each web page
                      // (PIP-660). A streaming list stays HTML. Only isStreaming decides:
                      // streamingReferences is kept after a stream (regenerate, agentic).
                      const links = message.isStreaming ? [] : referenceLinks(message.content);
                      if (links.length === 0) {
                        return (
                          <div
                            onClick={openInAppReference}
                            dangerouslySetInnerHTML={{
                              __html: normalizeLinksInHTML(stripTrackingFromHtml((message.isStreaming ? message.streamingReferences : message.references) || ''))
                            }}
                          />
                        );
                      }
                      return (
                        <div onClick={openInAppReference}>
                          {links.map(({ title, url }, idx) => {
                            const href = normalizeInternalLinks(url) ?? url;
                            // In-app links get no target, as normalizeLinksInHTML leaves them.
                            const external = !href.startsWith('/') && !href.startsWith('#');
                            return (
                              <span key={idx}>
                                {idx > 0 && <br />}
                                <a href={href} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{title}</a>
                                {isSaveableLink(href) && !isUploadedFile(href) && (
                                  <SaveLinkButton url={href} title={title} onSave={setSaveLinkTarget} />
                                )}
                              </span>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </DocumentLinkWrapper>
                </details>}
                
                {message.sources?.some((s: any) => s.type !== 'context_reuse') && <details className="mt-3 group">
                  <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground flex items-center gap-1">
                    <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
                    Sources ({message.sources!.filter((s: any) => s.type !== 'context_reuse').length})
                  </summary>
                  <DocumentLinkWrapper className="mt-2 space-y-2 max-h-[300px] overflow-y-auto" webLinksInNewTab>
                    {message.sources!.filter((s: any) => s.type !== 'context_reuse').map((source: any, idx: number) => {
                      const sourceUrl = regulationPathForSource(source);
                      const sourceTitle = source.title || source.document_title || `Source ${idx + 1}`;
                      // Its own page or file on the web, beside the in-app reader link (PIP-896).
                      const originalUrl = originalUrlForChatSource(source);
                      // When it was published, so old and new sources are told apart (PIP-222).
                      const dateLabel = sourceDateLabel(source);
                      return (
                        <div key={idx} className="pl-4 border-l-2 border-muted text-xs">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          {sourceUrl ? (
                            <a href={normalizeInternalLinks(sourceUrl)} target={sourceUrl.startsWith('/') ? '_self' : '_blank'} rel="noopener noreferrer" className="font-medium text-primary hover:underline flex items-center gap-1" onClick={(e) => {
                              const transformedUrl = normalizeInternalLinks(sourceUrl) ?? sourceUrl;
                              if (openUploadedFile(e, transformedUrl)) return;
                              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                              if (transformedUrl.startsWith('/')) {
                                e.preventDefault();
                                const docInfo = extractDocIdFromUrl(transformedUrl);
                                if (docInfo) {
                                  openDocumentTab({
                                    id: docInfo.docId,
                                    title: sourceTitle,
                                    regulationId: sourceTitle,
                                  });
                                } else {
                                  const separator = transformedUrl.includes('?') ? '&' : '?';
                                  navigate(`${transformedUrl}${separator}from=chat&conversation=${conversationId}`);
                                }
                                return;
                              }
                              // A web page is left to open in a new tab (PIP-1626).
                            }}>
                              {sourceTitle}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : <span className="font-medium">{sourceTitle}</span>}
                          {!message.isStreaming && sourceUrl && isSaveableLink(normalizeInternalLinks(sourceUrl) ?? sourceUrl) && !isUploadedFile(normalizeInternalLinks(sourceUrl) ?? sourceUrl) && (
                            <span className="inline-flex items-center">
                              <SaveLinkButton url={normalizeInternalLinks(sourceUrl) ?? sourceUrl} title={sourceTitle} onSave={setSaveLinkTarget} />
                            </span>
                          )}
                          {/* Older classic-chat sources copy the stored record's own fields, so
                              they can carry a session, a repealed flag or a document type (PIP-1641). */}
                          <NonCurrentBadge
                            marker={nonCurrentOf({
                              source: source.metadata?.source || source.source,
                              title: sourceTitle,
                              legislativeCycle: source.metadata?.legislative_cycle,
                              isRepealed: source.metadata?.is_repealed,
                              documentType: source.metadata?.document_type,
                            })}
                          />
                          {dateLabel && (
                            <span className="text-[11px] text-muted-foreground">{dateLabel}</span>
                          )}
                          {originalUrl && (
                            <a
                              href={originalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              data-open-in-new-tab
                              className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:underline"
                              aria-label={`Original source of ${sourceTitle} (opens in a new tab)`}
                            >
                              Original
                              <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                          {!message.isStreaming && originalUrl && isSaveableLink(originalUrl) && !isUploadedFile(originalUrl) &&
                            !(sourceUrl && isSameLink(originalUrl, normalizeInternalLinks(sourceUrl) ?? sourceUrl)) && (
                            <span className="inline-flex items-center">
                              <SaveLinkButton url={originalUrl} title={sourceTitle} onSave={setSaveLinkTarget} />
                            </span>
                          )}
                          </div>
                          {source.content && <div className="text-gray-600 dark:text-gray-300 mt-1 text-[11px] leading-tight">
                            {sourceSnippetText(source.content).slice(0, 150)}...
                          </div>}
                        </div>
                      );
                    })}
                  </DocumentLinkWrapper>
                </details>}

                {/* Sits outside the collapsed <details> on purpose: the
                    caveat has to be visible without expanding Sources. It
                    follows the AG opinions the answer links to, not the ones
                    the search merely returned (PIP-1418). */}
                {[
                  agNotices.get(message.id)?.current && AG_OPINION_CHAT_NOTE,
                  agNotices.get(message.id)?.historical && AG_HISTORICAL_CHAT_NOTE,
                ].map((note) => note && (
                  <p key={note} className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-snug text-muted-foreground">
                    <Info className="mt-px h-3 w-3 shrink-0" />
                    <span>{note}</span>
                  </p>
                ))}

                {/* AI Message Actions - positioned underneath the chat bubble.
                    A failed answer has its own "Try again" instead. */}
                {!message.isStreaming && !message.failed && <div className="flex gap-2 mt-2 items-center">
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
                  <CopyMessageButton />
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

              {isSharedView ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
                  <p className="text-sm text-muted-foreground">This is a shared conversation — read only.</p>
                  <Button size="sm" onClick={copySharedConversation}>
                    <CopyPlus className="h-3.5 w-3.5 mr-1.5" />
                    Copy to my conversations
                  </Button>
                </div>
              ) : (
                <StandardChatInput
                  ref={chatInputRef}
                  value={input}
                  onChange={setInput}
                  onSubmit={handleSendMessage}
                  onStop={handleStopGeneration}
                  placeholder={isLoadingTemplates ? "Loading templates..." : "Type your message..."}
                  disabled={uploadingFiles || isLoadingTemplates}
                  isLoading={isLoading}
                  showAttachment
                  onAttachmentClick={() => fileInputRef.current?.click()}
                  showVoice
                  showWebSearch
                  webSearchEnabled={webSearchEnabled}
                  onWebSearchToggle={() => setWebSearchEnabled(!webSearchEnabled)}
                  showReasoning
                  reasoningEnabled={reasoningEnabled}
                  onReasoningToggle={() => setReasoningEnabled(!reasoningEnabled)}
                  templates={templates}
                  selectedTemplateId={selectedTemplateId}
                  onTemplateChange={handleTemplateChange}
                />
              )}

              {/* Hidden File Input */}
              <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*,.pdf,.doc,.docx,.txt" />
            </div>
          </div>
        </>
      )}
        </div>
  );

  const chatPaneWithHeader = (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="relative z-[70] flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-background px-4">
        <h1 className="min-w-0 flex-1 text-sm font-medium text-foreground" title={conversationTitle}>
          {isEditingConversationTitle && conversationId && !isSharedView ? (
            <div className="flex max-w-xl items-center gap-1.5">
              <Input
                autoFocus
                value={conversationTitleDraft}
                onChange={(event) => setConversationTitleDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    saveConversationTitle();
                  }
                  if (event.key === "Escape") cancelConversationTitleEdit();
                }}
                aria-label="Conversation title"
                className="h-9 text-sm"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="Save conversation title"
                onClick={saveConversationTitle}
              >
                <Check className="h-4 w-4" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-9 w-9 shrink-0"
                aria-label="Cancel title edit"
                onClick={cancelConversationTitleEdit}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!conversationId || isSharedView}
              onClick={() => {
                setConversationTitleDraft(conversationTitle);
                setIsEditingConversationTitle(true);
              }}
              className="group flex max-w-full items-center gap-2 text-left disabled:cursor-default"
              aria-label={conversationId && !isSharedView ? "Rename conversation" : undefined}
            >
              <span className="truncate">{conversationTitle || "New conversation"}</span>
              {conversationId && !isSharedView && (
                <Pencil className="h-3.5 w-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
              )}
            </button>
          )}
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          {!showWelcomeScreen && searchChatButton("h-9 w-9 p-0")}
          {conversationId && !isSharedView && (
            <Button variant="outline" size="sm" className="h-9" onClick={shareConversation}>
              <Share2 className="mr-1.5 h-4 w-4" />
              Share
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            className="h-9"
            onClick={toggleHistoryPanel}
            aria-pressed={isHistoryPanelOpen}
          >
            History
          </Button>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">{chatArea}</div>
    </div>
  );

  return (
    <div className="h-screen flex bg-background overflow-hidden">
      {/* `isolate` keeps the chat's own layers (the z-70 header, the z-75 History
          backdrop, the z-80 History panel) inside this box, under
          panels and dialogs opened in a portal: the toolbar was drawing over the
          resource panel's header (PIP-965). On a phone the bottom nav, outside
          this box, is over it too, so History keeps clear of it. */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden isolate">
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
            hasMoreConversations={hasMoreConversationHistory}
            isLoadingMoreConversations={isLoadingMoreConversationHistory}
            isStarred={isStarred}
            onLoadConversation={loadConversation}
            onLoadMoreConversations={loadMoreConversationHistory}
            onToggleStar={toggleStar}
            onDeleteConversation={deleteConversation}
            onBulkDeleteConversations={handleBulkDeleteConversations}
            isDeletingHistory={isDeletingHistory}
            onRenameConversation={handleRenameConversation}
            className="w-72 border-l border-border shadow-xl max-md:pb-[calc(4rem+1px)]"
          />
        </div>

        {isHistoryPanelOpen && (
          <div
            className="absolute inset-0 z-[75]"
            onClick={() => setIsHistoryPanelOpen(false)}
            aria-hidden="true"
          />
        )}

        <div className="flex-1 min-w-0">{chatPaneWithHeader}</div>
      </div>

      <Dialog
        open={isDocumentPanelOpen}
        onOpenChange={(open) => {
          if (!open) closeAllDocumentTabs();
        }}
      >
        <DialogContent className="fixed inset-3 !left-3 !top-3 right-3 bottom-3 z-[100] flex h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-none !translate-x-0 !translate-y-0 flex-col gap-0 overflow-hidden rounded-xl border border-border bg-background p-0 shadow-2xl sm:rounded-xl [&>button]:hidden">
          <DialogTitle className="sr-only">Document viewer</DialogTitle>
          <div className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-background px-5">
            {openTabs.length > 1 ? (
              <Select value={activeTabId ?? undefined} onValueChange={setActiveTab}>
                <SelectTrigger className="h-9 w-[min(70vw,420px)] border-0 px-0 text-left text-sm font-medium shadow-none focus:ring-0">
                  <SelectValue placeholder="Choose a document" />
                </SelectTrigger>
                <SelectContent>
                  {openTabs.map((tab) => (
                    <SelectItem key={tab.id} value={tab.id}>
                      {tab.title || (tab.kind === "file" ? tab.fileName : tab.regulationId)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <span className="truncate text-sm font-medium text-foreground">
                {activeTab?.title || (activeTab?.kind === "file" ? activeTab.fileName : "Document")}
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={closeAllDocumentTabs}
              aria-label="Close document viewer"
              title="Close document viewer"
            >
              <X className="h-5 w-5" />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            {activeTabId && (activeTab?.kind === 'file' ? (
              <ChatFileViewerPanel url={activeTab.fileUrl} name={activeTab.fileName} />
            ) : (
              <DocumentViewerPanel
                docId={activeTabId}
                onOpenDocument={openReaderDocument}
                onStepDocument={stepTab}
                readerScroll={readerScroll}
              />
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <ChatSearch
        ref={chatSearchRef}
        pane={chatPane}
        enabled={!showWelcomeScreen}
        conversationId={conversationId}
      />

      <SubmitIdeaDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />
      <SaveLinkDialog target={saveLinkTarget} onClose={() => setSaveLinkTarget(null)} />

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

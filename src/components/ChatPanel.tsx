import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Send, Bot, User, Loader2, Paperclip, FileText, Image as ImageIcon, File, ThumbsUp, ThumbsDown, X, MessageCircle, ExternalLink, History, Check, ListChecks, Repeat } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { projectAssistantApi, type DocumentUpdateAction, type DocumentVersionListItem, type TaskProposalAction } from "../lib/projectAssistantApi";
import type { APISource, PromptTemplate } from "../types";
import { env } from "@/lib/env";
import { researchFetch } from "@/lib/apiAuth";
import ReactMarkdown from "react-markdown";
import { rehypeStripChatTracking } from "@/utils/chatTracking";
import remarkGfm from "remark-gfm";
import { CHAT_MARKDOWN_TABLES } from "@/components/chat/markdownTables";
import { supabase } from "@/integrations/supabase/client";
import { normalizeInternalLinks } from "@/utils/linkTransform";
import { useMclDocsForMessages } from "@/hooks/useMclRefDocs";
import { linkMclReferences } from "@/utils/mclReferences";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { CopyMessageButton } from "@/components/chat/CopyMessageButton";
import {
  CHAT_PROSE_CLASSES,
  isStorageOrSignedUrl,
  labelForStorageUrl,
  sanitizeChatMarkdown,
} from "@/utils/chatMarkdown";

interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  previewUrl?: string;
}

interface DocumentUpdateBadge {
  documentId: string;
  documentTitle: string;
  changeSummary: string;
  versionNumber: number;
}

type TaskRecurrence = "daily" | "weekly" | "monthly";

interface TaskProposalCard {
  name: string;
  taskType: "document" | "resource_finder";
  prompt: string;
  outputInstructions?: string;
  isRecurring: boolean;
  recurrence: TaskRecurrence;
  status: "pending" | "approving" | "approved" | "rejected";
  createdTaskId?: string;
  errorMessage?: string;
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
  documentUpdate?: DocumentUpdateBadge;
  taskProposal?: TaskProposalCard;
}

export interface OpenedDocumentForChat {
  id: string;
  title: string;
  content: string;
}

interface ChatPanelProps {
  regulation?: {
    id: string;
    title: string;
    regulationId: string;
    sourceId?: string;
  };
  projectId?: string;
  openedDocument?: OpenedDocumentForChat | null;
  openedDocumentVersions?: DocumentVersionListItem[];
  onDocumentUpdated?: (update: {
    documentId: string;
    content: string;
    wordCount: number;
    versionId: string;
    versionNumber: number;
    changeSummary: string;
  }) => void;
  onVersionRestored?: (update: {
    documentId: string;
    content: string;
    wordCount: number;
    versionId: string;
    versionNumber: number;
  }) => void;
  onTaskProposalApproved?: (proposal: {
    name: string;
    taskType: "document" | "resource_finder";
    prompt: string;
    outputInstructions?: string;
    isRecurring: boolean;
    recurrence: TaskRecurrence | null;
  }) => Promise<{ taskId: string } | void>;
  isCollapsed?: boolean;
  onToggle?: () => void;
}

export function ChatPanel({
  regulation,
  projectId,
  openedDocument,
  openedDocumentVersions,
  onDocumentUpdated,
  onVersionRestored,
  onTaskProposalApproved,
  isCollapsed = false,
  onToggle,
}: ChatPanelProps) {
  const versions = openedDocumentVersions ?? [];
  const projectMode = Boolean(projectId);
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  // MCL references in answers become links to the statute (PIP-1420).
  const mclDocs = useMclDocsForMessages(messages);
  const [input, setInput] = useState("");
  const [sources, setSources] = useState<APISource[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [conversationId, setConversationId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingSources, setIsLoadingSources] = useState(true);
  const [documentTemplates, setDocumentTemplates] = useState<PromptTemplate[]>([]);
  const [selectedDocumentTemplateId, setSelectedDocumentTemplateId] = useState<string>("");
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Versions come directly from ProjectsContext via props (already loaded — no fetch).
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);

  // File upload state
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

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
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const { toast } = useToast();

  const findPairedUserMessage = (
    messageList: Message[],
    aiMessageId: string,
  ): { aiMessage: Message; userMessage: Message } | null => {
    const messageIndex = messageList.findIndex((m) => m.id === aiMessageId);
    const aiMessage = messageList[messageIndex];
    if (!aiMessage || aiMessage.sender !== "ai" || aiMessage.isStreaming) {
      return null;
    }

    let userIndex = messageIndex - 1;
    while (userIndex >= 0 && messageList[userIndex].sender !== "user") {
      userIndex -= 1;
    }
    const userMessage = messageList[userIndex];
    if (!userMessage || userMessage.sender !== "user") {
      return null;
    }

    return { aiMessage, userMessage };
  };

  const persistMessageFeedback = async (
    feedbackType: "positive" | "negative",
    userMessage: Message,
    aiMessage: Message,
  ): Promise<string> => {
    if (!user?.id) {
      throw new Error("You must be signed in to submit feedback.");
    }
    if (!conversationId) {
      throw new Error("Conversation is not ready yet. Send a message and try again.");
    }

    const feedbackId = crypto.randomUUID();
    const { error } = await supabase.from("message_feedback").insert({
      id: feedbackId,
      user_id: user.id,
      conversation_id: conversationId,
      user_message: userMessage.content,
      agent_response: aiMessage.content,
      feedback_type: feedbackType,
      feedback_text: null,
    });

    if (error) throw error;
    return feedbackId;
  };

  const clearMessageFeedback = (messageId: string) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId ? { ...msg, feedback: undefined } : msg,
      ),
    );
  };

  // Auto-scroll to bottom
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load sources and initialize chat
  useEffect(() => {
    if (projectMode) {
      // Project-aware assistant: no sources needed, no regulation greeting.
      setConversationId(`asst_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);
      setMessages([
        {
          id: "ai-greeting",
          content:
            "Hi! I'm your project assistant. I can answer questions using this project's files, notes, and linked law — and when you have a document open I can edit it for you directly.",
          sender: "ai",
          timestamp: new Date(),
        },
      ]);
      setIsLoadingSources(false);
      return;
    }

    const loadSources = async () => {
      try {
        const sourcesData = await api.getSources();
        const sortedSources = sourcesData
          .filter((source) => source.name !== "Combined MCL And MAC")
          .sort((a, b) => a.name.localeCompare(b.name));
        setSources(sortedSources);
        
        // Set default source - prefer regulation's source if available
        if (regulation?.sourceId && sortedSources.find(s => s.id === regulation.sourceId)) {
          setSelectedSourceId(regulation.sourceId);
        } else if (sortedSources.length > 0) {
          setSelectedSourceId(sortedSources[0].id);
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
  }, [regulation, projectMode]);

  useEffect(() => {
    if (!projectMode) return;
    const loadDocumentTemplates = async () => {
      try {
        const res = await api.getDocumentPromptTemplates(1, 100);
        const templates = res.templates || [];
        setDocumentTemplates(templates);
        const active = templates.find((template) => template.is_active);
        if (active) {
          setSelectedDocumentTemplateId(active.id);
        } else if (templates.length > 0) {
          setSelectedDocumentTemplateId(templates[0].id);
        } else {
          setSelectedDocumentTemplateId("");
        }
      } catch (error) {
        console.error("Failed to load document templates:", error);
      }
    };
    void loadDocumentTemplates();
  }, [projectMode, projectId]);

  useEffect(() => {
    if (projectMode) return;

    const loadTemplates = async () => {
      try {
        const response = await api.getPromptTemplates();
        const nextTemplates = response.templates || [];
        setTemplates(nextTemplates);
        const active = nextTemplates.find((template) => template.is_active);
        setSelectedTemplateId(active?.id ?? nextTemplates[0]?.id ?? "");
      } catch {
        // Optional feature; ignore fetch failures.
      }
    };

    void loadTemplates();
  }, [projectMode]);

  const handleTemplateChange = async (templateId: string) => {
    if (!templateId) {
      setSelectedTemplateId("");
      return;
    }

    try {
      await api.activatePromptTemplate(templateId);
      setSelectedTemplateId(templateId);
      setTemplates((prev) =>
        prev.map((template) => ({
          ...template,
          is_active: template.id === templateId,
        })),
      );
    } catch {
      // Optional feature; ignore activation failures.
    }
  };

  const updateTaskProposal = (
    messageId: string,
    updates: Partial<TaskProposalCard>,
  ) => {
    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId && msg.taskProposal
          ? { ...msg, taskProposal: { ...msg.taskProposal, ...updates } }
          : msg,
      ),
    );
  };

  const handleApproveTaskProposal = async (messageId: string) => {
    const message = messages.find((m) => m.id === messageId);
    const proposal = message?.taskProposal;
    if (!proposal || proposal.status !== "pending") return;
    if (!onTaskProposalApproved) {
      toast({
        title: "Can't create task",
        description: "Task creation isn't available in this context.",
        variant: "destructive",
      });
      return;
    }
    updateTaskProposal(messageId, { status: "approving", errorMessage: undefined });
    try {
      const result = await onTaskProposalApproved({
        name: proposal.name,
        taskType: proposal.taskType,
        prompt: proposal.prompt,
        outputInstructions: proposal.outputInstructions,
        isRecurring: proposal.isRecurring,
        recurrence: proposal.isRecurring ? proposal.recurrence : null,
      });
      updateTaskProposal(messageId, {
        status: "approved",
        createdTaskId: result?.taskId,
      });
    } catch (err) {
      console.error("Failed to approve task proposal:", err);
      const errorMessage =
        err instanceof Error ? err.message : "Failed to create task.";
      updateTaskProposal(messageId, { status: "pending", errorMessage });
      toast({
        title: "Failed to create task",
        description: errorMessage,
        variant: "destructive",
      });
    }
  };

  const handleRejectTaskProposal = (messageId: string) => {
    const message = messages.find((m) => m.id === messageId);
    const proposal = message?.taskProposal;
    if (!proposal || proposal.status !== "pending") return;
    updateTaskProposal(messageId, { status: "rejected" });
  };

  const handleRestoreVersion = async (version: DocumentVersionListItem) => {
    if (!openedDocument?.id) return;
    setRestoringVersionId(version.id);
    try {
      const res = await projectAssistantApi.restoreVersion(openedDocument.id, version.id);
      onVersionRestored?.({
        documentId: res.document_id,
        content: res.content,
        wordCount: res.word_count,
        versionId: res.new_version.id,
        versionNumber: res.new_version.version_number,
      });
      toast({
        title: "Version restored",
        description: `Restored version ${version.version_number} as a new version.`,
      });
    } catch (err) {
      console.error("Failed to restore version:", err);
      toast({
        title: "Restore failed",
        description: "Could not restore that version.",
        variant: "destructive",
      });
    } finally {
      setRestoringVersionId(null);
    }
  };

  // Handle sending messages
  const handleSendMessage = async () => {
    if (!input.trim() || !user?.id || isLoading) return;
    if (!projectMode && !selectedSourceId) return;

    const userMessage: Message = {
      id: `user-${Date.now()}`,
      content: input.trim(),
      sender: "user",
      timestamp: new Date(),
      attachments: selectedFiles.length > 0 ? await uploadFilesToSupabase() : undefined
    };

    setMessages(prev => [...prev, userMessage]);
    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setSelectedFiles([]);
    setIsLoading(true);

    const aiMessageId = `ai-${Date.now()}`;
    const aiMessage: Message = {
      id: aiMessageId,
      content: "",
      sender: "ai",
      timestamp: new Date(),
      isStreaming: true
    };

    setMessages(prev => [...prev, aiMessage]);

    // Project-aware assistant path (auto-applies document updates + versions)
    if (projectMode && projectId) {
      try {
        const history = messages
          .filter((m) => m.id !== "ai-greeting" && !m.isStreaming)
          .slice(-20)
          .map((m) => ({
            role: (m.sender === "ai" ? "assistant" : "user") as "assistant" | "user",
            content: m.content,
          }));

        const res = await projectAssistantApi.chat(projectId, {
          user_id: user.id,
          message: userMessage.content,
          conversation_id: conversationId || undefined,
          document_prompt_template_id: selectedDocumentTemplateId || undefined,
          history,
          opened_document: openedDocument
            ? {
                id: openedDocument.id,
                title: openedDocument.title,
                content: openedDocument.content,
              }
            : undefined,
        });

        if (res.conversation_id && res.conversation_id !== conversationId) {
          setConversationId(res.conversation_id);
        }

        let badge: DocumentUpdateBadge | undefined;
        let taskProposal: TaskProposalCard | undefined;
        if (res.action && res.action.type === "document_update") {
          const action: DocumentUpdateAction = res.action;
          onDocumentUpdated?.({
            documentId: action.document_id,
            content: action.updated_content,
            wordCount: action.word_count,
            versionId: action.version.id,
            versionNumber: action.version.version_number,
            changeSummary: action.change_summary,
          });
          badge = {
            documentId: action.document_id,
            documentTitle: openedDocument?.title || "document",
            changeSummary: action.change_summary,
            versionNumber: action.version.version_number,
          };
          toast({
            title: "Document updated",
            description: `Saved as version ${action.version.version_number}.`,
          });
        } else if (res.action && res.action.type === "task_proposal") {
          const action: TaskProposalAction = res.action;
          const isRecurring = Boolean(action.is_recurring);
          const recurrence: TaskRecurrence =
            action.recurrence === "daily" ||
            action.recurrence === "weekly" ||
            action.recurrence === "monthly"
              ? action.recurrence
              : "weekly";
          taskProposal = {
            name: action.name,
            taskType: action.task_type,
            prompt: action.prompt,
            outputInstructions: action.output_instructions || undefined,
            isRecurring,
            recurrence,
            status: "pending",
          };
        }

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMessageId
              ? {
                  ...msg,
                  content: res.reply,
                  isStreaming: false,
                  documentUpdate: badge,
                  taskProposal,
                }
              : msg,
          ),
        );
      } catch (error) {
        console.error("Project assistant error:", error);
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMessageId
              ? { ...msg, content: "Sorry, something went wrong. Please try again.", isStreaming: false }
              : msg,
          ),
        );
        toast({
          title: "Assistant error",
          description: "Failed to get a response. Please try again.",
          variant: "destructive",
        });
      } finally {
        setIsLoading(false);
      }
      return;
    }

    try {
      const apiBaseUrl =
        env.VITE_API_BASE_URL || "https://mackinac-backend-production.up.railway.app";
      const response = await researchFetch(`${apiBaseUrl}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          user_id: user.id,
          query: userMessage.content,
          conversation_id: conversationId,
          source_id: selectedSourceId,
          prompt_template_id: selectedTemplateId || undefined,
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

  const handleThumbFeedback = async (
    messageId: string,
    feedbackType: "positive" | "negative",
  ) => {
    if (!user?.id) {
      toast({
        title: "Sign in required",
        description: "Sign in to leave feedback on assistant answers.",
        variant: "destructive",
      });
      return;
    }

    const paired = findPairedUserMessage(messages, messageId);
    if (!paired) {
      toast({
        title: "Cannot save feedback",
        description: "Feedback is only available for assistant replies to your messages.",
        variant: "destructive",
      });
      return;
    }

    setMessages((prev) =>
      prev.map((msg) =>
        msg.id === messageId
          ? {
              ...msg,
              feedback: {
                ...msg.feedback,
                liked: feedbackType === "positive",
              },
            }
          : msg,
      ),
    );

    try {
      const feedbackId = await persistMessageFeedback(
        feedbackType,
        paired.userMessage,
        paired.aiMessage,
      );

      toast({
        title: "Feedback recorded",
        description: "Thank you! You can add a comment if you'd like.",
      });

      setFeedbackDialog({
        open: true,
        messageId,
        feedbackId,
        feedbackType,
      });
    } catch (error) {
      console.error("Error saving feedback:", error);
      clearMessageFeedback(messageId);
      toast({
        title: "Could not save feedback",
        description:
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleThumbsUp = (messageId: string) => {
    void handleThumbFeedback(messageId, "positive");
  };

  const handleThumbsDown = (messageId: string) => {
    void handleThumbFeedback(messageId, "negative");
  };

  const handleFeedbackSubmit = async () => {
    if (!feedbackDialog.feedbackId || !feedbackText.trim()) {
      setFeedbackDialog({
        open: false,
        messageId: null,
        feedbackId: null,
        feedbackType: null,
      });
      setFeedbackText("");
      return;
    }

    if (!user?.id) {
      toast({
        title: "Sign in required",
        description: "Sign in to submit feedback comments.",
        variant: "destructive",
      });
      return;
    }

    setIsSubmittingFeedback(true);
    try {
      const { error } = await supabase
        .from("message_feedback")
        .update({ feedback_text: feedbackText.trim() })
        .eq("id", feedbackDialog.feedbackId)
        .eq("user_id", user.id);

      if (error) throw error;

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === feedbackDialog.messageId
            ? {
                ...msg,
                feedback: {
                  ...msg.feedback,
                  feedbackText: feedbackText.trim(),
                },
              }
            : msg,
        ),
      );

      toast({
        title: "Feedback submitted",
        description: "Thank you for your detailed feedback!",
      });

      setFeedbackDialog({
        open: false,
        messageId: null,
        feedbackId: null,
        feedbackType: null,
      });
      setFeedbackText("");
    } catch (error) {
      console.error("Error updating feedback:", error);
      toast({
        title: "Could not submit comment",
        description:
          error instanceof Error
            ? error.message
            : "Something went wrong. Please try again.",
        variant: "destructive",
      });
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  if (isCollapsed) {
    return (
      <div className="h-full w-full border-r border-border bg-background">
        <Button
          variant="ghost"
          className="h-full w-full rounded-none p-0 text-foreground transition-colors hover:bg-muted/40 hover:text-foreground active:bg-muted active:text-foreground"
          onClick={onToggle}
        >
          <div className="-rotate-90 flex items-center gap-2 whitespace-nowrap">
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span className="text-xs font-medium">AI Assistant</span>
          </div>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full w-full border-l bg-background">
      {/* Project mode header — shows open document + version history */}
      {projectMode && (
        <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2 bg-muted/30">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <span className="text-xs text-muted-foreground truncate">
              {openedDocument ? (
                <>
                  Editing <span className="font-medium text-foreground">{openedDocument.title || "Untitled"}</span>
                </>
              ) : (
                "No document open — open one to edit"
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={selectedDocumentTemplateId || "__none__"}
              onValueChange={(value) =>
                setSelectedDocumentTemplateId(value === "__none__" ? "" : value)
              }
            >
              <SelectTrigger className="h-7 min-w-[170px] text-xs">
                <SelectValue placeholder="Output template" />
              </SelectTrigger>
              <SelectContent>
                {documentTemplates.length === 0 ? (
                  <SelectItem value="__none__">No template</SelectItem>
                ) : (
                  documentTemplates.map((template) => (
                    <SelectItem key={template.id} value={template.id}>
                      {template.name}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>

            {openedDocument && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs">
                    <History className="h-3.5 w-3.5" />
                    {versions.length > 0
                      ? `v${versions.find((v) => v.is_current)?.version_number ?? versions.length}`
                      : "Versions"}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-72 max-h-96 overflow-y-auto">
                  <DropdownMenuLabel className="text-xs">Version history</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {versions.length === 0 ? (
                    <div className="px-2 py-3 text-xs text-muted-foreground text-center">
                      No versions yet. Ask the assistant to make an edit.
                    </div>
                  ) : (
                    [...versions]
                      .sort((a, b) => b.version_number - a.version_number)
                      .map((v) => (
                        <DropdownMenuItem
                          key={v.id}
                          className="flex flex-col items-start gap-0.5 py-2 cursor-pointer"
                          disabled={v.is_current || restoringVersionId !== null}
                          onClick={() => !v.is_current && handleRestoreVersion(v)}
                        >
                          <div className="flex items-center gap-2 w-full">
                            <span className="text-xs font-medium">v{v.version_number}</span>
                            {v.is_current && (
                              <span className="text-[10px] uppercase tracking-wide text-primary flex items-center gap-0.5">
                                <Check className="h-3 w-3" /> current
                              </span>
                            )}
                            {restoringVersionId === v.id && (
                              <Loader2 className="h-3 w-3 animate-spin ml-auto" />
                            )}
                            <span className="text-[10px] text-muted-foreground ml-auto">
                              {new Date(v.created_at).toLocaleString(undefined, {
                                month: "short",
                                day: "numeric",
                                hour: "numeric",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          {v.change_description && (
                            <span className="text-[11px] text-muted-foreground line-clamp-2">
                              {v.change_description}
                            </span>
                          )}
                        </DropdownMenuItem>
                      ))
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </div>
      )}

      {/* Messages */}
      <ScrollArea className="flex-1 p-4">
        <div className="space-y-4">
          {messages.map((message) => (
            <div key={message.id} data-copy-scope className={`flex gap-3 ${message.sender === "user" ? "justify-end" : ""}`}>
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
                    <DocumentLinkWrapper className={CHAT_PROSE_CLASSES}>
                      {/* Only the answer is copied, not the notices and task cards below it. */}
                      <div data-copy-root>
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        rehypePlugins={[rehypeStripChatTracking]}
                        components={{
                          a: ({ children, href, ...props }) => {
                            const childText = typeof children === "string" ? children : "";
                            const linkLabel =
                              childText && !/^https?:\/\//i.test(childText.trim())
                                ? children
                                : isStorageOrSignedUrl(href)
                                  ? labelForStorageUrl(href || "")
                                  : children;
                            return (
                              <a
                                href={normalizeInternalLinks(href)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-primary hover:text-primary/80 underline underline-offset-2"
                                {...props}
                              >
                                {linkLabel}
                              </a>
                            );
                          },
                          table: message.isStreaming
                            ? CHAT_MARKDOWN_TABLES.partial
                            : CHAT_MARKDOWN_TABLES.ready,
                        }}
                      >
                        {message.isStreaming
                          ? sanitizeChatMarkdown(message.content, { streaming: true })
                          : linkMclReferences(sanitizeChatMarkdown(message.content), mclDocs)}
                      </ReactMarkdown>
                      </div>
                      {message.isStreaming && <Loader2 className="h-3 w-3 animate-spin inline ml-1" />}
                      {message.documentUpdate && (
                        <div className="mt-2 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/30 px-2 py-1.5 text-xs">
                          <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className="text-emerald-900 dark:text-emerald-200 truncate">
                            Applied to <span className="font-medium">{message.documentUpdate.documentTitle}</span>{" "}
                            — saved as v{message.documentUpdate.versionNumber}
                          </span>
                        </div>
                      )}
                      {message.taskProposal && (
                        <div className="mt-2 rounded-md border border-blue-200 bg-blue-50 dark:border-blue-900/40 dark:bg-blue-950/30 p-3">
                          <div className="flex items-start gap-2">
                            <ListChecks className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                                  Proposed task
                                </span>
                                <span className="text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                                  {message.taskProposal.taskType === "document"
                                    ? "Document"
                                    : "Resource finder"}
                                </span>
                                {message.taskProposal.isRecurring && (
                                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide font-medium px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                                    <Repeat className="h-2.5 w-2.5" />
                                    {message.taskProposal.recurrence}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-sm font-medium text-blue-950 dark:text-blue-100 break-words">
                                {message.taskProposal.name}
                              </p>
                              <p className="mt-1 text-xs text-blue-900/80 dark:text-blue-200/80 whitespace-pre-wrap break-words">
                                {message.taskProposal.prompt}
                              </p>
                              {message.taskProposal.status === "pending" && (
                                <div className="mt-3 space-y-2 rounded-md bg-white/40 dark:bg-blue-900/20 p-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                      <Repeat className="h-3.5 w-3.5 text-blue-700 dark:text-blue-300" />
                                      <span className="text-xs font-medium text-blue-900 dark:text-blue-100">
                                        Recurring
                                      </span>
                                    </div>
                                    <Switch
                                      checked={message.taskProposal.isRecurring}
                                      onCheckedChange={(checked) =>
                                        updateTaskProposal(message.id, {
                                          isRecurring: checked,
                                          recurrence:
                                            message.taskProposal?.recurrence ?? "weekly",
                                        })
                                      }
                                    />
                                  </div>
                                  {message.taskProposal.isRecurring && (
                                    <div className="space-y-1.5">
                                      <Select
                                        value={message.taskProposal.recurrence}
                                        onValueChange={(v) =>
                                          updateTaskProposal(message.id, {
                                            recurrence: v as TaskRecurrence,
                                          })
                                        }
                                      >
                                        <SelectTrigger className="h-7 text-xs">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                          <SelectItem value="daily">Daily</SelectItem>
                                          <SelectItem value="weekly">Weekly</SelectItem>
                                          <SelectItem value="monthly">Monthly</SelectItem>
                                        </SelectContent>
                                      </Select>
                                      <p className="text-[10px] text-blue-900/70 dark:text-blue-200/70">
                                        Runs at 9:00 AM Eastern. The first run will also start now on approve.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              )}
                              {message.taskProposal.errorMessage && (
                                <p className="mt-2 text-xs text-red-700 dark:text-red-300">
                                  {message.taskProposal.errorMessage}
                                </p>
                              )}
                              <div className="mt-3 flex items-center gap-2">
                                {message.taskProposal.status === "pending" && (
                                  <>
                                    <Button
                                      size="sm"
                                      className="h-7 px-3 text-xs"
                                      onClick={() => handleApproveTaskProposal(message.id)}
                                    >
                                      {message.taskProposal.isRecurring
                                        ? "Approve & schedule"
                                        : "Approve & run"}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-3 text-xs"
                                      onClick={() => handleRejectTaskProposal(message.id)}
                                    >
                                      Reject
                                    </Button>
                                  </>
                                )}
                                {message.taskProposal.status === "approving" && (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-blue-900 dark:text-blue-200">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Creating task…
                                  </span>
                                )}
                                {message.taskProposal.status === "approved" && (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                                    <Check className="h-3.5 w-3.5" />
                                    {message.taskProposal.isRecurring
                                      ? `Recurring task saved — first run started`
                                      : "Task created and running"}
                                  </span>
                                )}
                                {message.taskProposal.status === "rejected" && (
                                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <X className="h-3.5 w-3.5" />
                                    Rejected
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </DocumentLinkWrapper>
                  ) : (
                    <p className="text-sm">{message.content}</p>
                  )}
                  
                  {message.attachments && message.attachments.length > 0 && (
                    <DocumentLinkWrapper className="mt-3">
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
                    </DocumentLinkWrapper>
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
                    <CopyMessageButton size="sm" />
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
        <div ref={messagesEndRef} />
      </ScrollArea>

      {/* Input area */}
      <div className="p-4">
        {!projectMode && (
          <div className="mb-2">
            <Select
              value={selectedTemplateId || "__none__"}
              onValueChange={(value) =>
                void handleTemplateChange(value === "__none__" ? "" : value)
              }
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Prompt template (optional)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">No template</SelectItem>
                {templates.map((template) => (
                  <SelectItem key={template.id} value={template.id}>
                    {template.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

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
            <Textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                const el = textareaRef.current;
                if (el) {
                  el.style.height = "auto";
                  el.style.height = `${el.scrollHeight}px`;
                }
              }}
              onKeyDown={handleKeyPress}
              placeholder={
                projectMode
                  ? openedDocument
                    ? "Ask or edit this document…"
                    : "Ask about this project…"
                  : "Type your message..."
              }
              disabled={isLoading || (!projectMode && !selectedSourceId)}
              className="pr-10 resize-none overflow-hidden min-h-0 text-sm leading-5 py-2"
              rows={1}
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
            disabled={!input.trim() || isLoading || (!projectMode && !selectedSourceId)}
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
              onClick={() => void handleFeedbackSubmit()}
              disabled={!feedbackText.trim() || isSubmittingFeedback}
            >
              {isSubmittingFeedback ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Add Comment"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
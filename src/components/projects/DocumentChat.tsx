import { useState, useRef, useEffect } from "react";
import { History, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { VersionCard } from "./VersionCard";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { ChatInputArea } from "@/components/chat/ChatInputArea";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { api } from "@/lib/api";

interface DocumentChatProps {
  document: ProjectDocument;
  onSendMessage: (message: string) => void;
  onAIResponse: (response: string, newContent?: string) => void;
  onSelectVersion?: (versionId: string) => void;
  activeVersionId?: string | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  isStreaming?: boolean;
}

export function DocumentChat({ document, onSendMessage, onAIResponse, onSelectVersion, activeVersionId }: DocumentChatProps) {
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [localMessages, setLocalMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  // Load message history when opening the document
  useEffect(() => {
    const loadMessages = async () => {
      try {
        const data = await api.getDocumentMessages(document.id);
        if (data.messages && data.messages.length > 0) {
          setLocalMessages(
            data.messages.map((msg) => ({
              id: msg.id,
              role: msg.role as "user" | "assistant",
              content: msg.content,
              timestamp: msg.created_at,
            }))
          );
        }
      } catch (err) {
        console.error("Failed to load document messages:", err);
      }
    };
    loadMessages();
  }, [document.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localMessages, isLoading]);

  // Show initial greeting only when there are no messages from API; otherwise just show messages.
  const NEW_DOCUMENT_GREETING =
    "Let's create your document! Tell me what you'd like to write about, and I'll help you draft an outline first. What's the main topic or goal of this document?";
  const initialAssistantMessage = (content: string): ChatMessage => ({
    id: "initial",
    role: "assistant",
    content,
    timestamp: document.createdAt ?? new Date().toISOString(),
  });
  const displayMessages: ChatMessage[] =
    localMessages.length > 0
      ? localMessages
      : [
          initialAssistantMessage(
            document.content ? "Chat history is loading, please wait...": NEW_DOCUMENT_GREETING
          ),
        ];

  // Show short placeholder in left panel for assistant messages that are generated documents
  const displayContent = (msg: ChatMessage): string => {
    if (msg.role !== "assistant") return msg.content;
    const c = msg.content;
    if (!c) return c;
    const isDocumentLike = c.length > 400 || /^\s*#\s/m.test(c);
    if (isDocumentLike) return "Generated document. View in editor on the right.";
    return c;
  };

  const handleSubmit = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput("");
    setError(null);
    const userMsgId = `user-${Date.now()}`;
    const aiMsgId = `ai-${Date.now()}`;
    const generatingPlaceholder = "Generating your document...";
    const donePlaceholder = "Document generated. View it in the editor on the right.";
    setLocalMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: userMessage, timestamp: new Date().toISOString() },
      { id: aiMsgId, role: "assistant", content: generatingPlaceholder, timestamp: new Date().toISOString(), isStreaming: true },
    ]);
    onSendMessage(userMessage);
    setIsLoading(true);

    let fullContent = "";

    try {
      console.log('🚀 Streaming document generation...');
      await api.streamDocumentContent(document.id, userMessage, (chunk) => {
        fullContent += chunk;
        // Keep short placeholder on left; full document is shown only on the right
        setLocalMessages((prev) =>
          prev.map((msg) => (msg.id === aiMsgId ? { ...msg, content: generatingPlaceholder } : msg))
        );
      });

      if (!fullContent) {
        throw new Error('No content received from stream');
      }

      setLocalMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId ? { ...msg, content: donePlaceholder, isStreaming: false } : msg
        )
      );

      api.saveDocumentAfterStream(document.id, fullContent, userMessage).then(() => {
        console.log('💾 Document saved');
        toast.success('Document saved');
      }).catch((saveErr) => {
        console.error('Save failed:', saveErr);
        toast.error('Document generated but save failed', { description: String(saveErr) });
      });

      onAIResponse("Document generated.", fullContent);
      toast.success("Document generated!");
    } catch (err) {
      console.error('❌ Generation failed:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate document';
      setError(errorMessage);
      setLocalMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId
            ? { ...msg, content: `Error: ${errorMessage}`, isStreaming: false }
            : msg
        )
      );
      toast.error("Generation failed", { description: errorMessage });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-background">
      {/* Error Banner */}
      {error && (
        <div className="px-4 py-2 bg-destructive/10 border-b border-destructive/20">
          <div className="max-w-3xl mx-auto flex items-center gap-2 text-sm text-destructive">
            <AlertCircle className="h-4 w-4" />
            {error}
          </div>
        </div>
      )}

      {/* Message history: initial greeting (bot icon) when no messages, then user/assistant bubbles */}
      <div className="flex-1 overflow-y-auto min-h-0">
        <div className="max-w-3xl mx-auto p-4 space-y-4">
          {displayMessages.map((msg) => (
            <ChatMessageBubble
              key={msg.id}
              role={msg.role}
              content={displayContent(msg)}
              avatarUrl={msg.role === "user" ? profile?.avatar_url : undefined}
              userName={msg.role === "user" ? profile?.name : undefined}
              isStreaming={msg.isStreaming ?? false}
            />
          ))}
          {isLoading && !displayMessages.some((m) => m.isStreaming) && (
            <ChatMessageBubble role="assistant" content="" isStreaming />
          )}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Version History */}
      {document.versions.length > 0 && (
        <div className="border-t border-border">
          <button
            onClick={() => setShowVersions(!showVersions)}
            className="w-full flex items-center justify-between px-4 py-2 hover:bg-muted/50 transition-colors"
          >
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Version History</span>
              <span className="text-xs text-muted-foreground">
                ({document.versions.length} version{document.versions.length !== 1 ? "s" : ""})
              </span>
            </div>
            {showVersions ? (
              <ChevronUp className="h-4 w-4 text-muted-foreground" />
            ) : (
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
          
          {showVersions && (
            <div className="px-4 pb-3 space-y-2 max-h-48 overflow-y-auto">
              {document.versions.map((version) => (
                <VersionCard 
                  key={version.id} 
                  version={version}
                  isActive={activeVersionId === version.id}
                  onClick={() => onSelectVersion?.(version.id)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Input - pinned at bottom */}
      <ChatInputArea
        value={input}
        onChange={setInput}
        onSubmit={handleSubmit}
        placeholder={document.content ? "Ask AI to refine your document..." : "Describe what document you want to create..."}
        isLoading={isLoading}
      />
    </div>
  );
}

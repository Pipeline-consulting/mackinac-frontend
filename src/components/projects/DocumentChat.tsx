import { useState, useRef, useEffect } from "react";
import { History, ChevronDown, ChevronUp, AlertCircle, Sparkles, Loader2 } from "lucide-react";
import { ProjectDocument } from "@/contexts/ProjectsContext";
import { VersionCard } from "./VersionCard";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { ChatInputArea } from "@/components/chat/ChatInputArea";
import { useAuth } from "@/contexts/AuthContext";
import { useProfile } from "@/hooks/useProfile";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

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
  const [sessionId, setSessionId] = useState<string>("0"); // Start with "0" for new session
  const [summaryGenerated, setSummaryGenerated] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { user } = useAuth();
  const { data: profile } = useProfile(user?.id);

  // Load message history when opening the document (only if document has content)
  useEffect(() => {
    if (document.content && document.content.trim().length > 0) {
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
    }
  }, [document.id, document.content]);

  // Initialize chat for new documents (send empty message to get first question)
  useEffect(() => {
    if (isNewDocument && localMessages.length === 0 && !isLoading && sessionId === "0") {
      const initializeChat = async () => {
        try {
          setIsLoading(true);
          const response = await api.chatDocumentContent(
            document.id,
            "", // Empty message to get first question
            sessionId
          );
          
          // Update session ID if it was "0" (new session created)
          if (sessionId === "0" && response.session_id) {
            setSessionId(response.session_id);
          }
          
          // Update summary state
          if (response.summary_generated) {
            setSummaryGenerated(true);
            setSummary(response.summary);
          }
          
          // Add AI response (first question)
          setLocalMessages([
            {
              id: `initial-${Date.now()}`,
              role: "assistant",
              content: response.message,
              timestamp: response.timestamp,
            },
          ]);
        } catch (err) {
          console.error("Failed to initialize chat:", err);
          setError(err instanceof Error ? err.message : "Failed to initialize chat");
        } finally {
          setIsLoading(false);
        }
      };
      
      initializeChat();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localMessages, isLoading]);

  // For new documents (no content), show chat interface with question collection
  // For existing documents (with content), show regular chat
  const isNewDocument = !document.content || document.content.trim().length === 0;
  
  const displayMessages: ChatMessage[] = localMessages.length > 0 
    ? localMessages 
    : [];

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
    
    // Add user message immediately
    setLocalMessages((prev) => [
      ...prev,
      { id: userMsgId, role: "user", content: userMessage, timestamp: new Date().toISOString() },
    ]);
    onSendMessage(userMessage);
    setIsLoading(true);

    try {
      if (isNewDocument) {
        // Use new chat endpoint for question collection
        console.log('💬 Chatting with document (question collection)...');
        const response = await api.chatDocumentContent(
          document.id,
          userMessage,
          sessionId
        );
        
        // Update session ID if it was "0" (new session created)
        if (sessionId === "0" && response.session_id) {
          setSessionId(response.session_id);
        }
        
        // Update summary state
        if (response.summary_generated && response.summary) {
          setSummaryGenerated(true);
          setSummary(response.summary);
          console.log("✅ Summary received:", response.summary.substring(0, 100) + "...");
        }
        
        // Add AI response (just the message, not the full summary)
        setLocalMessages((prev) => [
          ...prev,
          {
            id: aiMsgId,
            role: "assistant",
            content: response.message, // This should be a simple acknowledgment, not the full summary
            timestamp: response.timestamp,
          },
        ]);
        
        // Only call onAIResponse if summary is NOT generated (to avoid updating document with chat message)
        if (!response.summary_generated) {
          onAIResponse(response.message);
        }
        
        if (response.summary_generated) {
          toast.success("All questions answered! Summary generated. Click 'Generate Document' to create your document.");
        }
      } else {
        // For existing documents, use streaming generation
        const generatingPlaceholder = "Generating your document...";
        const donePlaceholder = "Document generated. View it in the editor on the right.";
        
        setLocalMessages((prev) => [
          ...prev,
          { id: aiMsgId, role: "assistant", content: generatingPlaceholder, timestamp: new Date().toISOString(), isStreaming: true },
        ]);

        let fullContent = "";

        console.log('🚀 Streaming document generation...');
        await api.streamDocumentContent(document.id, userMessage, (chunk) => {
          fullContent += chunk;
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
      }
    } catch (err) {
      console.error('❌ Chat/Generation failed:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to process request';
      setError(errorMessage);
      setLocalMessages((prev) =>
        prev.map((msg) =>
          msg.id === aiMsgId
            ? { ...msg, content: `Error: ${errorMessage}`, isStreaming: false }
            : msg
        )
      );
      toast.error("Request failed", { description: errorMessage });
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateDocument = async () => {
    if (!summary || isGenerating) return;
    
    setIsGenerating(true);
    setError(null);
    
    try {
      console.log('🚀 Generating document from summary...');
      const response = await api.generateDocumentContent(
        document.id,
        "Generate the document based on the summary provided.",
        undefined, // agent_id - will use default
        undefined, // agent_instructions
        summary, // summary
        sessionId // session_id
      );
      
      // Update document content with the generated document
      onAIResponse("Document generated from summary.", response.content);
      toast.success("Document generated successfully!");
      
      // Don't clear chat state - keep the conversation visible
      // The document is now in the editor on the right
      
    } catch (err) {
      console.error('❌ Document generation failed:', err);
      const errorMessage = err instanceof Error ? err.message : 'Failed to generate document';
      setError(errorMessage);
      toast.error("Generation failed", { description: errorMessage });
    } finally {
      setIsGenerating(false);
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

      {/* Generate Button - shown when summary is generated */}
      {isNewDocument && summaryGenerated && summary && (
        <div className="border-t border-border p-4 bg-muted/30">
          <div className="max-w-3xl mx-auto space-y-3">
            <div className="p-3 bg-background rounded-lg border border-border">
              <p className="text-sm font-medium mb-2 text-green-600 dark:text-green-400">
                ✓ Summary Generated Successfully
              </p>
              <div className="max-h-32 overflow-y-auto">
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{summary}</p>
              </div>
            </div>
            <Button
              onClick={handleGenerateDocument}
              disabled={isGenerating}
              className="w-full"
              size="lg"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Generating Document...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 mr-2" />
                  Generate Document
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Input - pinned at bottom */}
      <div className="border-t border-border">
        <ChatInputArea
          value={input}
          onChange={setInput}
          onSubmit={handleSubmit}
          placeholder={
            isNewDocument
              ? summaryGenerated
                ? "All questions answered! Click 'Generate Document' above to create your document."
                : "Answer the question above..."
              : "Ask AI to refine your document..."
          }
          isLoading={isLoading}
          disabled={isNewDocument && summaryGenerated}
        />
      </div>
    </div>
  );
}

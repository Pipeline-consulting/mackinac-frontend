import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ExternalLink, Eye, FileText, History, Loader2, SquarePen, ThumbsDown, ThumbsUp } from "lucide-react";
import { AskJackMessageList } from "@/components/ask-jack/AskJackMessageList";
import { StandardChatInput } from "@/components/chat/StandardChatInput";
import { TaskProposalCard, type TaskProposal, type TaskRecurrence } from "@/components/projects/TaskProposalCard";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useAskJackChat, type AskJackMessage } from "@/hooks/useAskJackChat";
import { useFollowAnswer } from "@/hooks/useFollowAnswer";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { api } from "@/lib/api";
import { projectPage } from "@/lib/askJack";
import {
  projectAssistantApi,
  type AssistantChatAction,
  type DocumentVersionListItem,
  type TaskProposalAction,
} from "@/lib/projectAssistantApi";
import type { PromptTemplate } from "@/types";

interface DocumentChange {
  documentId: string;
  content: string;
  wordCount: number;
  versionId: string;
  versionNumber: number;
}

export interface ProjectAskJackProps {
  project: { id: string; title: string };
  openedDocument: { id: string; title: string; content?: string } | null;
  openedDocumentVersions: DocumentVersionListItem[];
  onDocumentUpdated: (update: DocumentChange & { changeSummary: string }) => void;
  onVersionRestored: (update: DocumentChange) => void;
  onTaskProposalApproved: (proposal: {
    name: string;
    taskType: "document" | "resource_finder";
    prompt: string;
    outputInstructions?: string;
    isRecurring: boolean;
    recurrence: TaskRecurrence | null;
  }) => Promise<{ taskId: string } | void>;
  /** Resolves when the editor's last change is saved, so JACK reads what is on screen. */
  whenSaved?: () => Promise<unknown> | undefined;
}

/** How long a question waits for the editor's save before it is sent anyway. */
const SAVE_WAIT_MS = 3000;
/** When to look for an edit after Stop: the save can finish after the answer was cut off. */
const STOPPED_EDIT_CHECKS_MS = [2000, 7000];

function toProposal(action: TaskProposalAction, fromHistory: boolean | undefined): TaskProposal {
  return {
    name: action.name,
    taskType: action.task_type,
    prompt: action.prompt,
    outputInstructions: action.output_instructions || undefined,
    isRecurring: Boolean(action.is_recurring),
    recurrence: action.recurrence ?? "weekly",
    status: fromHistory ? "closed" : "pending",
  };
}

/**
 * The project chat on the Ask JACK agent (PIP-1674): the same answers, steps,
 * sources and saved history as Ask JACK, plus what only a project has. JACK
 * can change the open document and draft a task.
 */
export function ProjectAskJack({
  project,
  openedDocument,
  openedDocumentVersions: versions,
  onDocumentUpdated,
  onVersionRestored,
  onTaskProposalApproved,
  whenSaved,
}: ProjectAskJackProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [restoringVersionId, setRestoringVersionId] = useState<string | null>(null);
  /** What the user did with a draft, by the id of the message that carries it. */
  const [proposals, setProposals] = useState<Record<string, Partial<TaskProposal>>>({});
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState<{ feedbackId: string; positive: boolean } | null>(null);
  const [commentText, setCommentText] = useState("");
  const [savingComment, setSavingComment] = useState(false);

  // Versions the page already shows, so an edit is applied once.
  const knownVersions = useRef(new Set<string>());
  versions.forEach((version) => knownVersions.current.add(version.id));
  // What the editor shows now, for the check after Stop.
  const shownContent = useRef<string | undefined>(undefined);
  shownContent.current = openedDocument?.content;

  const applyAction = (action: AssistantChatAction) => {
    if (action.type !== "document_update") return;
    knownVersions.current.add(action.version.id);
    onDocumentUpdated({
      documentId: action.document_id,
      content: action.updated_content,
      wordCount: action.word_count,
      versionId: action.version.id,
      versionNumber: action.version.version_number,
      changeSummary: action.change_summary,
    });
    toast({ title: "Document updated", description: `Saved as version ${action.version.version_number}.` });
  };

  const chat = useAskJackChat({
    onAction: applyAction,
    storageKey: user?.id ? `project-chat:${user.id}:${project.id}` : undefined,
  });
  const follow = useFollowAnswer(chat.messages);

  const page = useMemo(
    () =>
      projectPage(
        { id: project.id, title: project.title },
        openedDocument ? { id: openedDocument.id, title: openedDocument.title } : null,
        templateId || null
      ),
    // By value: the page builds these objects again on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.id, project.title, openedDocument?.id, openedDocument?.title, templateId]
  );

  useEffect(() => {
    let current = true;
    api
      .getDocumentPromptTemplates(1, 100)
      .then((response) => {
        if (!current) return;
        const loaded = response.templates || [];
        setTemplates(loaded);
        setTemplateId((loaded.find((template) => template.is_active) ?? loaded[0])?.id ?? "");
      })
      .catch((error) => console.error("Failed to load document templates:", error));
    return () => {
      current = false;
    };
  }, []);

  const ask = async (question: string) => {
    if (!question.trim() || chat.isLoading) return;
    follow.toEnd();
    // JACK reads the saved document, so the last keystrokes should be in it.
    // A save that fails or hangs must not swallow the question: it is sent
    // anyway, and JACK answers from the last saved text.
    await Promise.race([
      Promise.resolve(whenSaved?.()).catch((error) => console.error("The document's save failed:", error)),
      new Promise((resolve) => setTimeout(resolve, SAVE_WAIT_MS)),
    ]);
    chat.send(question, page);
  };

  const stopTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => stopTimers.current.forEach(clearTimeout), []);

  /** An edit JACK saved that this page was never told about. */
  const applyUnseenEdit = async (documentId: string) => {
    const { data, error } = await supabase
      .from("project_document_versions")
      .select("id, version_number, content, change_description")
      .eq("document_id", documentId)
      .order("version_number", { ascending: false })
      .limit(1);
    const latest = data?.[0];
    if (error || !latest || knownVersions.current.has(latest.id)) return;
    knownVersions.current.add(latest.id);
    const content = latest.content ?? "";
    // The editor already has it: nothing to tell.
    if (content === shownContent.current) return;
    onDocumentUpdated({
      documentId,
      content,
      wordCount: content.trim().split(/\s+/).filter(Boolean).length,
      versionId: latest.id,
      versionNumber: latest.version_number,
      changeSummary: latest.change_description ?? "",
    });
    toast({
      title: "Document updated",
      description: `JACK had already saved version ${latest.version_number} when you stopped it.`,
    });
  };

  // Stop ends the answer, not an edit that is already being saved, and the
  // stopped answer never tells this page about it.
  const stop = () => {
    chat.stop();
    const documentId = openedDocument?.id;
    if (!documentId) return;
    stopTimers.current.forEach(clearTimeout);
    stopTimers.current = STOPPED_EDIT_CHECKS_MS.map((delay) =>
      setTimeout(() => void applyUnseenEdit(documentId), delay)
    );
  };

  const restoreVersion = async (version: DocumentVersionListItem) => {
    if (!openedDocument) return;
    setRestoringVersionId(version.id);
    try {
      const restored = await projectAssistantApi.restoreVersion(openedDocument.id, version.id);
      onVersionRestored({
        documentId: restored.document_id,
        content: restored.content,
        wordCount: restored.word_count,
        versionId: restored.new_version.id,
        versionNumber: restored.new_version.version_number,
      });
      toast({
        title: "Version restored",
        description: `Restored version ${version.version_number} as a new version.`,
      });
    } catch (error) {
      console.error("Failed to restore version:", error);
      toast({ title: "Restore failed", description: "Could not restore that version.", variant: "destructive" });
    } finally {
      setRestoringVersionId(null);
    }
  };

  const proposalOf = (message: AskJackMessage): TaskProposal | null =>
    message.action?.type === "task_proposal"
      ? { ...toProposal(message.action, message.fromHistory), ...proposals[message.id] }
      : null;

  const changeProposal = (messageId: string, updates: Partial<TaskProposal>) =>
    setProposals((prev) => ({ ...prev, [messageId]: { ...prev[messageId], ...updates } }));

  const approve = async (message: AskJackMessage) => {
    const proposal = proposalOf(message);
    if (!proposal || proposal.status !== "pending") return;
    changeProposal(message.id, { status: "approving", errorMessage: undefined });
    try {
      await onTaskProposalApproved({
        name: proposal.name,
        taskType: proposal.taskType,
        prompt: proposal.prompt,
        outputInstructions: proposal.outputInstructions,
        isRecurring: proposal.isRecurring,
        recurrence: proposal.isRecurring ? proposal.recurrence : null,
      });
      changeProposal(message.id, { status: "approved" });
    } catch (error) {
      console.error("Failed to approve task proposal:", error);
      const errorMessage = error instanceof Error ? error.message : "Failed to create task.";
      changeProposal(message.id, { status: "pending", errorMessage });
      toast({ title: "Failed to create task", description: errorMessage, variant: "destructive" });
    }
  };

  const rate = async (message: AskJackMessage, positive: boolean) => {
    const index = chat.messages.findIndex((item) => item.id === message.id);
    const question = chat.messages
      .slice(0, index)
      .reverse()
      .find((item) => item.role === "user");
    if (!user?.id || !chat.conversationId || !question) return;
    setLiked((prev) => ({ ...prev, [message.id]: positive }));
    const feedbackId = crypto.randomUUID();
    const { error } = await supabase.from("message_feedback").insert({
      id: feedbackId,
      user_id: user.id,
      conversation_id: chat.conversationId,
      user_message: question.content,
      agent_response: message.content,
      feedback_type: positive ? "positive" : "negative",
      feedback_text: null,
    });
    if (error) {
      console.error("Error saving feedback:", error);
      setLiked((prev) => {
        const { [message.id]: _removed, ...rest } = prev;
        return rest;
      });
      toast({ title: "Could not save feedback", description: "Please try again.", variant: "destructive" });
      return;
    }
    toast({ title: "Feedback recorded", description: "Thank you! You can add a comment if you'd like." });
    setComment({ feedbackId, positive });
  };

  const closeComment = () => {
    setComment(null);
    setCommentText("");
  };

  const saveComment = async () => {
    if (!comment || !user?.id || !commentText.trim()) return closeComment();
    setSavingComment(true);
    const { error } = await supabase
      .from("message_feedback")
      .update({ feedback_text: commentText.trim() })
      .eq("id", comment.feedbackId)
      .eq("user_id", user.id);
    setSavingComment(false);
    if (error) {
      console.error("Error updating feedback:", error);
      toast({ title: "Could not save the comment", description: "Please try again.", variant: "destructive" });
      return;
    }
    toast({ title: "Feedback submitted", description: "Thank you for your detailed feedback!" });
    closeComment();
  };

  const currentVersion = versions.find((version) => version.is_current)?.version_number ?? versions.length;

  return (
    <section aria-label="Project chat" className="flex h-full w-full min-h-0 flex-col border-l bg-background">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-xs text-muted-foreground">
            {openedDocument ? (
              <>
                Editing <span className="font-medium text-foreground">{openedDocument.title || "Untitled"}</span>
              </>
            ) : (
              "No document open — open one to edit"
            )}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Select value={templateId || "__none__"} onValueChange={(value) => setTemplateId(value === "__none__" ? "" : value)}>
            <SelectTrigger className="h-7 min-w-[130px] max-w-[170px] text-xs" aria-label="Output template">
              <SelectValue placeholder="Output template" />
            </SelectTrigger>
            <SelectContent>
              {templates.length === 0 ? (
                <SelectItem value="__none__">No template</SelectItem>
              ) : (
                templates.map((template) => (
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
                  {versions.length > 0 ? `v${currentVersion}` : "Versions"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-96 w-72 overflow-y-auto">
                <DropdownMenuLabel className="text-xs">Version history</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {versions.length === 0 ? (
                  <div className="px-2 py-3 text-center text-xs text-muted-foreground">
                    No versions yet. Ask JACK to make an edit.
                  </div>
                ) : (
                  [...versions]
                    .sort((a, b) => b.version_number - a.version_number)
                    .map((version) => (
                      <DropdownMenuItem
                        key={version.id}
                        className="flex cursor-pointer flex-col items-start gap-0.5 py-2"
                        disabled={version.is_current || restoringVersionId !== null}
                        onClick={() => !version.is_current && void restoreVersion(version)}
                      >
                        <div className="flex w-full items-center gap-2">
                          <span className="text-xs font-medium">v{version.version_number}</span>
                          {version.is_current && (
                            <span className="flex items-center gap-0.5 text-[10px] uppercase tracking-wide text-primary">
                              <Check className="h-3 w-3" /> current
                            </span>
                          )}
                          {restoringVersionId === version.id && <Loader2 className="ml-auto h-3 w-3 animate-spin" />}
                          <span className="ml-auto text-[10px] text-muted-foreground">
                            {new Date(version.created_at).toLocaleString(undefined, {
                              month: "short",
                              day: "numeric",
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {version.change_description && (
                          <span className="line-clamp-2 text-[11px] text-muted-foreground">
                            {version.change_description}
                          </span>
                        )}
                      </DropdownMenuItem>
                    ))
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {chat.conversationId && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="New chat"
                aria-label="New chat"
                onClick={chat.newChat}
              >
                <SquarePen className="h-3.5 w-3.5" />
              </Button>
              <Button asChild variant="ghost" size="icon" className="h-7 w-7">
                <Link
                  to={`/chat?conversation=${chat.conversationId}`}
                  target="_blank"
                  title="Open in Chat"
                  aria-label="Open in Chat (new tab)"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </Link>
              </Button>
            </>
          )}
        </div>
      </header>

      <AskJackMessageList
        chat={chat}
        follow={follow}
        page={page}
        onAsk={(question) => void ask(question)}
        intro="Ask about this project's files, notes and linked law. JACK can also search Michigan law and Mackinac articles, and when you have a document open it can edit it for you."
        extras={(message) => {
          const proposal = proposalOf(message);
          return (
            <>
              {message.action?.type === "document_update" && (
                <div className="ml-11 mt-2 flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-xs dark:border-emerald-900/40 dark:bg-emerald-950/30">
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="truncate text-emerald-900 dark:text-emerald-200">
                    Applied to the document — saved as v{message.action.version.version_number}
                  </span>
                </div>
              )}
              {proposal && (
                <TaskProposalCard
                  proposal={proposal}
                  onChange={(updates) => changeProposal(message.id, updates)}
                  onApprove={() => void approve(message)}
                  onReject={() => changeProposal(message.id, { status: "rejected" })}
                />
              )}
            </>
          );
        }}
        actions={(message) =>
          message.content && !message.fromHistory ? (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                aria-label="Good answer"
                onClick={() => void rate(message, true)}
              >
                <ThumbsUp className={`h-3 w-3 ${liked[message.id] === true ? "text-green-600" : ""}`} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 w-6 p-0"
                aria-label="Bad answer"
                onClick={() => void rate(message, false)}
              >
                <ThumbsDown className={`h-3 w-3 ${liked[message.id] === false ? "text-red-600" : ""}`} />
              </Button>
            </>
          ) : null
        }
      />

      <div className="shrink-0 space-y-2 border-t p-3">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Eye className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            JACK can see: <span className="font-medium text-foreground">{page.label}</span>
          </span>
        </p>
        <StandardChatInput
          value={chat.draft}
          onChange={chat.setDraft}
          onSubmit={() => void ask(chat.draft)}
          onStop={stop}
          isLoading={chat.isLoading}
          placeholder={openedDocument ? "Ask or edit this document…" : "Ask about this project…"}
          showWebSearch
          webSearchEnabled={chat.webSearch}
          onWebSearchToggle={chat.toggleWebSearch}
        />
      </div>

      <Dialog open={comment !== null} onOpenChange={(open) => !open && closeComment()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a comment (optional)</DialogTitle>
            <DialogDescription>
              Your {comment?.positive ? "positive" : "negative"} feedback has been recorded. You can add additional
              details if you'd like.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={commentText}
            onChange={(event) => setCommentText(event.target.value)}
            placeholder="Share more details about your experience..."
            rows={4}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={closeComment}>
              Skip
            </Button>
            <Button onClick={() => void saveComment()} disabled={!commentText.trim() || savingComment}>
              {savingComment ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Submitting...
                </>
              ) : (
                "Add Comment"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  );
}

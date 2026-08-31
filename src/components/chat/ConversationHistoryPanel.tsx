import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Clock,
  Star,
  StarOff,
  Trash2,
  Pencil,
  MoreVertical,
  Loader2,
  Search,
} from "lucide-react";
import { formatDistanceToNow, isToday, isYesterday, differenceInDays } from "date-fns";

export type HistoryGroupName =
  | "Starred"
  | "Today"
  | "Yesterday"
  | "Last 7 days"
  | "Last 30 days"
  | "Older";

export type BulkDeleteRequest = {
  group: HistoryGroupName;
  conversationIds: string[];
};

interface Conversation {
  id: string;
  title: string;
  date: string;
  templateName?: string;
  messages: any[];
  pinned?: boolean;
  external_conversation_id?: string;
}

interface ConversationHistoryPanelProps {
  conversationId: string;
  sortedConversationHistory: Conversation[];
  isLoadingConversationHistory: boolean;
  hasMoreConversations: boolean;
  isLoadingMoreConversations: boolean;
  isStarred: (id: string) => boolean;
  onLoadConversation: (conversation: Conversation) => void;
  onLoadMoreConversations: () => void;
  onToggleStar: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onBulkDeleteConversations: (request: BulkDeleteRequest) => Promise<void> | void;
  isDeletingHistory?: boolean;
  onRenameConversation: (id: string, newTitle: string) => void;
  className?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

// Group conversations by time period - now uses isStarred function
function groupConversationsByDate(conversations: Conversation[], isStarred: (id: string) => boolean) {
  const groups: Record<HistoryGroupName, Conversation[]> = {
    Starred: [],
    Today: [],
    Yesterday: [],
    "Last 7 days": [],
    "Last 30 days": [],
    Older: [],
  };

  conversations.forEach((conv) => {
    // Use isStarred function instead of pinned property
    if (isStarred(conv.id)) {
      groups.Starred.push(conv);
      return;
    }

    const date = new Date(conv.date);
    const now = new Date();
    const daysDiff = differenceInDays(now, date);

    if (isToday(date)) {
      groups.Today.push(conv);
    } else if (isYesterday(date)) {
      groups.Yesterday.push(conv);
    } else if (daysDiff <= 7) {
      groups["Last 7 days"].push(conv);
    } else if (daysDiff <= 30) {
      groups["Last 30 days"].push(conv);
    } else {
      groups.Older.push(conv);
    }
  });

  return groups;
}

const GROUP_DELETE_COPY: Record<
  HistoryGroupName,
  { title: string; description: string; action: string }
> = {
  Starred: {
    title: "Delete starred conversations?",
    description: "This permanently removes every conversation in Starred. This cannot be undone.",
    action: "Delete starred",
  },
  Today: {
    title: "Delete today's conversations?",
    description: "This permanently removes every conversation under Today. This cannot be undone.",
    action: "Delete today",
  },
  Yesterday: {
    title: "Delete yesterday's conversations?",
    description: "This permanently removes every conversation under Yesterday. This cannot be undone.",
    action: "Delete yesterday",
  },
  "Last 7 days": {
    title: "Delete last 7 days?",
    description: "This permanently removes every conversation under Last 7 days. This cannot be undone.",
    action: "Delete last 7 days",
  },
  "Last 30 days": {
    title: "Delete last 30 days?",
    description: "This permanently removes every conversation under Last 30 days. This cannot be undone.",
    action: "Delete last 30 days",
  },
  Older: {
    title: "Delete older conversations?",
    description: "This permanently removes every conversation under Older. This cannot be undone.",
    action: "Delete older",
  },
};

function formatConversationTime(dateString: string): string {
  const date = new Date(dateString);
  if (isToday(date)) {
    return formatDistanceToNow(date, { addSuffix: true });
  } else if (isYesterday(date)) {
    return "Yesterday";
  }
  return formatDistanceToNow(date, { addSuffix: true });
}

export function ConversationHistoryPanel({
  conversationId,
  sortedConversationHistory,
  isLoadingConversationHistory,
  hasMoreConversations,
  isLoadingMoreConversations,
  isStarred,
  onLoadConversation,
  onLoadMoreConversations,
  onToggleStar,
  onDeleteConversation,
  onBulkDeleteConversations,
  isDeletingHistory = false,
  onRenameConversation,
  className,
  onMouseEnter,
  onMouseLeave,
}: ConversationHistoryPanelProps) {
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [editingConversationId, setEditingConversationId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [pendingGroupDelete, setPendingGroupDelete] = useState<BulkDeleteRequest | null>(null);

  const normalizedSearchTerm = searchTerm.trim().toLowerCase();
  const filteredConversations = normalizedSearchTerm
    ? sortedConversationHistory.filter((conversation) =>
      conversation.title.toLowerCase().includes(normalizedSearchTerm)
    )
    : sortedConversationHistory;

  const groupedConversations = groupConversationsByDate(filteredConversations, isStarred);

  return (
    <div
      className={`flex flex-col bg-background h-full ${className ?? ""}`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="p-3 border-b border-border">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-2">
          Chat history
        </div>
        <div className="relative">
          <Search className="h-4 w-4 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search history"
            className="h-9 text-sm pl-8"
          />
        </div>
      </div>

      {/* Conversation History List */}
      <ScrollArea className="flex-1">
        <div className="p-2">
          {isLoadingConversationHistory && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {!isLoadingConversationHistory && filteredConversations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center px-4">
              <Clock className="h-10 w-10 text-muted-foreground mb-3" />
              {normalizedSearchTerm ? (
                <>
                  <p className="text-sm text-muted-foreground">No matches found</p>
                  <p className="text-xs text-muted-foreground mt-1">Try a different search</p>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">No history yet</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Start chatting to see conversations here
                  </p>
                </>
              )}
            </div>
          ) : (
            !isLoadingConversationHistory &&
            Object.entries(groupedConversations).map(([groupName, conversations]) => {
              if (conversations.length === 0) return null;
              const historyGroup = groupName as HistoryGroupName;

              return (
                <div key={groupName} className="mb-4">
                  <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground flex items-center justify-between gap-1">
                    <span>{groupName}</span>
                    {!normalizedSearchTerm && (
                      <button
                        type="button"
                        disabled={isDeletingHistory}
                        aria-label={`Delete ${groupName} conversations`}
                        className="p-0.5 rounded hover:bg-muted-foreground/10 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                        onClick={() =>
                          setPendingGroupDelete({
                            group: historyGroup,
                            conversationIds: conversations.map((conversation) => conversation.id),
                          })
                        }
                      >
                        {isDeletingHistory && pendingGroupDelete?.group === historyGroup ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {conversations.map((conversation) => (
                      <div
                        key={conversation.id}
                        className={`group flex items-center gap-1 p-2 rounded-md cursor-pointer transition-colors ${
                          conversation.id === conversationId
                            ? "bg-primary/10 text-primary"
                            : "hover:bg-muted"
                        }`}
                        onClick={() => {
                          if (editingConversationId !== conversation.id) {
                            onLoadConversation(conversation);
                          }
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          {editingConversationId === conversation.id ? (
                            <Input
                              value={editingValue}
                              onChange={(e) => setEditingValue(e.target.value)}
                              onBlur={() => {
                                if (editingValue.trim()) {
                                  onRenameConversation(conversation.id, editingValue);
                                }
                                setEditingConversationId(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  if (editingValue.trim()) {
                                    onRenameConversation(conversation.id, editingValue);
                                  }
                                  setEditingConversationId(null);
                                }
                                if (e.key === "Escape") {
                                  setEditingConversationId(null);
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="h-6 text-sm py-0"
                              autoFocus
                            />
                          ) : (
                            <p className="text-sm truncate">{conversation.title}</p>
                          )}
                        </div>
                        <DropdownMenu
                          onOpenChange={(open) => {
                            if (!open) setDeleteConfirmId(null);
                          }}
                        >
                          <DropdownMenuTrigger asChild>
                            <button
                              className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-muted-foreground/10 transition-opacity"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreVertical className="h-3.5 w-3.5 text-muted-foreground" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-40 bg-popover z-[90]">
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleStar(conversation.id, conversation.title);
                              }}
                            >
                              {isStarred(conversation.id) ? (
                                <>
                                  <StarOff className="h-4 w-4 mr-2" />
                                  Unstar
                                </>
                              ) : (
                                <>
                                  <Star className="h-4 w-4 mr-2" />
                                  Star
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingValue(conversation.title);
                                setEditingConversationId(conversation.id);
                              }}
                            >
                              <Pencil className="h-4 w-4 mr-2" />
                              Rename
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (deleteConfirmId === conversation.id) {
                                  onDeleteConversation(conversation.id);
                                } else {
                                  setDeleteConfirmId(conversation.id);
                                }
                              }}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              {deleteConfirmId === conversation.id
                                ? "Confirm delete?"
                                : "Delete"}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}

          {!isLoadingConversationHistory &&
            hasMoreConversations &&
            !normalizedSearchTerm && (
              <div className="flex justify-center py-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onLoadMoreConversations}
                  disabled={isLoadingMoreConversations}
                  className="text-xs"
                >
                  {isLoadingMoreConversations ? "Loading..." : "Load more"}
                </Button>
              </div>
            )}
        </div>
      </ScrollArea>

      <AlertDialog
        open={pendingGroupDelete !== null}
        onOpenChange={(open) => {
          if (!open && !isDeletingHistory) {
            setPendingGroupDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pendingGroupDelete
                ? GROUP_DELETE_COPY[pendingGroupDelete.group].title
                : "Delete history?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pendingGroupDelete
                ? GROUP_DELETE_COPY[pendingGroupDelete.group].description
                : "This cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeletingHistory}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeletingHistory || !pendingGroupDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!pendingGroupDelete) return;
                await onBulkDeleteConversations(pendingGroupDelete);
                setPendingGroupDelete(null);
              }}
            >
              {isDeletingHistory
                ? "Deleting..."
                : pendingGroupDelete
                  ? GROUP_DELETE_COPY[pendingGroupDelete.group].action
                  : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

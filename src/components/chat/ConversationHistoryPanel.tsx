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
  Plus,
  Clock,
  Star,
  StarOff,
  Trash2,
  FileText,
  MoreVertical,
  ChevronDown,
  Loader2,
  MessageSquare,
} from "lucide-react";
import { formatDistanceToNow, isToday, isYesterday, differenceInDays } from "date-fns";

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
  conversationTitle: string;
  conversationHistory: Conversation[];
  sortedConversationHistory: Conversation[];
  isLoadingConversationHistory: boolean;
  isLoadingConversation: boolean;
  isEditingTitle: boolean;
  editingTitleValue: string;
  isStarred: (id: string) => boolean;
  onNewChat: () => void;
  onLoadConversation: (conversation: Conversation) => void;
  onToggleStar: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  onStartEditTitle: () => void;
  onSaveTitle: () => void;
  onCancelEditTitle: () => void;
  onEditingTitleChange: (value: string) => void;
  titleInputRef: React.RefObject<HTMLInputElement>;
}

// Group conversations by time period - now uses isStarred function
function groupConversationsByDate(conversations: Conversation[], isStarred: (id: string) => boolean) {
  const groups: { [key: string]: Conversation[] } = {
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
  conversationTitle,
  conversationHistory,
  sortedConversationHistory,
  isLoadingConversationHistory,
  isLoadingConversation,
  isEditingTitle,
  editingTitleValue,
  isStarred,
  onNewChat,
  onLoadConversation,
  onToggleStar,
  onDeleteConversation,
  onStartEditTitle,
  onSaveTitle,
  onCancelEditTitle,
  onEditingTitleChange,
  titleInputRef,
}: ConversationHistoryPanelProps) {
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [displayedConversations, setDisplayedConversations] = useState(50);

  const groupedConversations = groupConversationsByDate(sortedConversationHistory, isStarred);

  return (
    <div className="w-64 flex flex-col bg-muted/30 border-r border-border h-full">
      {/* Header with New Chat button */}
      <div className="p-3 border-b border-border">
        <Button
          variant="outline"
          className="w-full justify-start gap-2 text-sm"
          onClick={onNewChat}
        >
          <Plus className="h-4 w-4" />
          New Chat
        </Button>
      </div>

      {/* Current Conversation Title */}
      <div className="p-3 border-b border-border">
        <div className="text-xs text-muted-foreground mb-1">Current conversation</div>
        {isEditingTitle ? (
          <Input
            ref={titleInputRef}
            value={editingTitleValue}
            onChange={(e) => onEditingTitleChange(e.target.value)}
            onBlur={onSaveTitle}
            onKeyDown={(e) => {
              if (e.key === "Enter") onSaveTitle();
              if (e.key === "Escape") onCancelEditTitle();
            }}
            className="h-8 text-sm font-medium"
          />
        ) : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1.5 w-full px-2 py-1.5 rounded-md hover:bg-muted transition-colors text-sm font-medium text-left">
                <MessageSquare className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                <span className="flex-1 truncate">{conversationTitle}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48 bg-popover">
              <DropdownMenuItem
                onClick={() => {
                  if (conversationId) {
                    onToggleStar(conversationId, conversationTitle || "Untitled Conversation");
                  }
                }}
              >
                {isStarred(conversationId || "") ? (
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
              <DropdownMenuItem onClick={onStartEditTitle}>
                <FileText className="h-4 w-4 mr-2" />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onClick={() => {
                  if (conversationId) {
                    onDeleteConversation(conversationId);
                  }
                }}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Conversation History List */}
      <ScrollArea className="flex-1">
        <div className="p-2">
          {isLoadingConversationHistory && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          )}

          {!isLoadingConversationHistory && sortedConversationHistory.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center px-4">
              <Clock className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-sm text-muted-foreground">No history yet</p>
              <p className="text-xs text-muted-foreground mt-1">
                Start chatting to see conversations here
              </p>
            </div>
          ) : (
            !isLoadingConversationHistory &&
            Object.entries(groupedConversations).map(([groupName, conversations]) => {
              if (conversations.length === 0) return null;

              return (
                <div key={groupName} className="mb-4">
                  <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
                    {groupName}
                  </div>
                  <div className="space-y-0.5">
                    {conversations.slice(0, displayedConversations).map((conversation) => (
                      <div
                        key={conversation.id}
                        className={`group flex items-center gap-1 p-2 rounded-md cursor-pointer transition-colors ${
                          conversation.id === conversationId
                            ? "bg-primary/10 text-primary"
                            : "hover:bg-muted"
                        }`}
                        onClick={() => onLoadConversation(conversation)}
                      >
                        <div className="flex-1 min-w-0">
                          <p className="text-sm truncate">{conversation.title}</p>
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
                          <DropdownMenuContent align="end" className="w-40 bg-popover">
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
            sortedConversationHistory.length > displayedConversations && (
              <div className="flex justify-center py-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setDisplayedConversations((prev) =>
                      Math.min(prev + 20, sortedConversationHistory.length)
                    )
                  }
                  className="text-xs"
                >
                  Load more
                </Button>
              </div>
            )}
        </div>
      </ScrollArea>
    </div>
  );
}

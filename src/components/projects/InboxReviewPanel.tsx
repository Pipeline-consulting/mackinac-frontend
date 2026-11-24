import { FileText, Inbox, Link as LinkIcon, ThumbsUp, ThumbsDown, ChevronLeft, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { CHAT_MARKDOWN_TABLES } from "@/components/chat/markdownTables";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

export interface InboxItem {
  id: string;
  title: string;
  summary: string;
  automationName: string;
  generatedAt: string;
  type: string;
  content?: string;
  url?: string;
  resourceUrl?: string;
}

interface InboxReviewPanelProps {
  items: InboxItem[];
  selectedItemId: string | null;
  searchQuery?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  approveLabel?: string;
  onSelectItem: (id: string) => void;
  onDeselectItem: () => void;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}

export function InboxReviewPanel({
  items,
  selectedItemId,
  searchQuery,
  emptyTitle = "Inbox is empty",
  emptyDescription = "AI-generated items will appear here when automations run.",
  approveLabel = "Add to project?",
  onSelectItem,
  onDeselectItem,
  onApprove,
  onReject,
}: InboxReviewPanelProps) {
  const filteredItems = items.filter(
    item => !searchQuery || item.title.toLowerCase().includes(searchQuery.toLowerCase())
  );
  const openItem = selectedItemId ? items.find(i => i.id === selectedItemId) : null;

  if (openItem) {
    const itemUrl = openItem.url || openItem.resourceUrl;

    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <button
            onClick={onDeselectItem}
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
            Back to Inbox
          </button>
        </div>
        <div className="rounded-lg border border-border bg-white p-6">
          <div className="flex items-start justify-between gap-4 mb-1">
            <h2 className="text-base font-semibold leading-snug">{openItem.title}</h2>
            <button
              onClick={onDeselectItem}
              className="shrink-0 p-1 rounded hover:bg-muted text-muted-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground/60 mb-6">
            via {openItem.automationName} · {formatDistanceToNow(new Date(openItem.generatedAt), { addSuffix: true })}
          </p>
          {openItem.content ? (
            <DocumentLinkWrapper className="prose prose-sm max-w-none text-foreground">
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{ table: CHAT_MARKDOWN_TABLES.ready }}
              >
                {openItem.content}
              </ReactMarkdown>
            </DocumentLinkWrapper>
          ) : itemUrl ? (
            <div className="rounded-lg border border-border bg-muted/30 p-4">
              <p className="text-sm text-muted-foreground leading-relaxed">{openItem.summary}</p>
              <a
                href={itemUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-primary hover:underline mt-2 block truncate"
              >
                {itemUrl}
              </a>
            </div>
          ) : null}
          <div className="flex items-center gap-2 mt-8 pt-6 border-t border-border">
            <span className="text-sm text-muted-foreground mr-2">{approveLabel}</span>
            <button
              onClick={() => onApprove(openItem.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
            >
              <ThumbsUp className="h-4 w-4" />
              Yes
            </button>
            <button
              onClick={() => onReject(openItem.id)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors"
            >
              <ThumbsDown className="h-4 w-4" />
              No
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (filteredItems.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
        <Inbox className="h-12 w-12 text-muted-foreground mb-4" />
        <h3 className="text-base font-medium text-foreground mb-2">
          {searchQuery ? "No matching items" : emptyTitle}
        </h3>
        <p className="text-sm text-muted-foreground text-center max-w-sm">
          {searchQuery ? "Try another search term." : emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-white overflow-hidden">
      {filteredItems.map((item, index, arr) => (
        <div
          key={item.id}
          className={cn(
            "flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-muted/40 transition-colors",
            index < arr.length - 1 && "border-b border-border"
          )}
          onClick={() => onSelectItem(item.id)}
        >
          <div className="shrink-0 text-muted-foreground">
            {item.type === "resource" || item.type === "link" ? (
              <LinkIcon className="h-4 w-4" />
            ) : item.type === "citation" ? (
              <FileText className="h-4 w-4" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium truncate">{item.title}</p>
            <p className="text-xs text-muted-foreground truncate">{item.summary}</p>
            <p className="text-[10px] text-muted-foreground/60 mt-0.5">
              via {item.automationName} · {formatDistanceToNow(new Date(item.generatedAt), { addSuffix: true })}
            </p>
          </div>
          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => onReject(item.id)}
              className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
              title="No — remove"
            >
              <ThumbsDown className="h-4 w-4" />
            </button>
            <button
              onClick={() => onApprove(item.id)}
              className="p-1.5 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors"
              title="Yes — add"
            >
              <ThumbsUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

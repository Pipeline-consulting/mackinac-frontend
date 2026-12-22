import { useId } from "react";
import { Bot } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import ReactMarkdown from "react-markdown";
import { rehypeStripChatTracking } from "@/utils/chatTracking";
import remarkGfm from "remark-gfm";
import { StreamingStatus } from "@/components/chat/StreamingStatus";
import { ThinkingGridLoader } from "@/components/chat/ThinkingGridLoader";
import { CHAT_MARKDOWN_TABLES } from "@/components/chat/markdownTables";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { useMclDocsForMessages } from "@/hooks/useMclRefDocs";
import { linkMclReferences } from "@/utils/mclReferences";
import {
  CHAT_PROSE_CLASSES,
  isStorageOrSignedUrl,
  labelForStorageUrl,
  sanitizeChatMarkdown,
} from "@/utils/chatMarkdown";

interface ChatMessageBubbleProps {
  role: "user" | "assistant";
  content: string;
  avatarUrl?: string;
  userName?: string;
  isStreaming?: boolean;
  timeToFirstTokenMs?: number | null;
  className?: string;
  /** See DocumentLinkWrapper: a website opens in a new tab, not the side panel. */
  webLinksInNewTab?: boolean;
}

export function ChatMessageBubble({
  role,
  content,
  avatarUrl,
  userName,
  isStreaming,
  timeToFirstTokenMs,
  className,
  webLinksInNewTab,
}: ChatMessageBubbleProps) {
  const isUser = role === "user";
  // MCL references in the answer become links to the statute (PIP-1420).
  const messageId = useId();
  const mclDocs = useMclDocsForMessages(
    isUser ? [] : [{ id: messageId, sender: "ai", content, isStreaming }]
  );
  const timeToFirstTokenSeconds =
    typeof timeToFirstTokenMs === "number" ? (timeToFirstTokenMs / 1000).toFixed(1) : null;

  if (isUser) {
    return (
      <div className={cn("flex gap-3 justify-end", className)}>
        <div className="flex items-start gap-3 max-w-2xl p-3 rounded-lg bg-muted">
          <div className="flex-1">
            <p className="text-sm text-foreground whitespace-pre-wrap">{content}</p>
          </div>
          <Avatar className="w-8 h-8 flex-shrink-0">
            <AvatarImage src={avatarUrl || "/default-avatar.jpg"} alt="User" />
            <AvatarFallback>{userName?.charAt(0) || "U"}</AvatarFallback>
          </Avatar>
        </div>
      </div>
    );
  }

  // AI/Assistant message
  return (
    <div className={cn("flex gap-3 justify-start", className)}>
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary flex items-center justify-center">
        {isStreaming && !content ? (
          <ThinkingGridLoader />
        ) : (
          <Bot className="h-4 w-4 text-primary-foreground" />
        )}
      </div>
      <div className="flex-1 max-w-3xl">
        {timeToFirstTokenSeconds && (
          <div className="mb-1 text-muted-foreground text-xs tabular-nums">
            {timeToFirstTokenSeconds}s
          </div>
        )}

        {isStreaming && !content ? (
          <StreamingStatus label="Working on it" searching={false} />
        ) : (
          <DocumentLinkWrapper className={CHAT_PROSE_CLASSES} webLinksInNewTab={webLinksInNewTab}>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              rehypePlugins={[rehypeStripChatTracking]}
              components={{
                a: ({ href, children, ...props }) => {
                  const childText = typeof children === "string" ? children : "";
                  const linkLabel =
                    childText && !/^https?:\/\//i.test(childText.trim())
                      ? children
                      : isStorageOrSignedUrl(href)
                        ? labelForStorageUrl(href || "")
                        : children;
                  return (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-primary hover:text-primary/80 underline underline-offset-2"
                      {...props}
                    >
                      {linkLabel}
                    </a>
                  );
                },
                table: isStreaming ? CHAT_MARKDOWN_TABLES.partial : CHAT_MARKDOWN_TABLES.ready,
              }}
            >
              {isStreaming
                ? sanitizeChatMarkdown(content, { streaming: true })
                : linkMclReferences(sanitizeChatMarkdown(content), mclDocs)}
            </ReactMarkdown>
          </DocumentLinkWrapper>
        )}
      </div>
    </div>
  );
}

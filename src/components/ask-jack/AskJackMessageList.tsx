import type { ReactNode } from "react";
import { ChevronRight, ExternalLink, RotateCcw } from "lucide-react";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { CopyMessageButton } from "@/components/chat/CopyMessageButton";
import { StreamingStatus } from "@/components/chat/StreamingStatus";
import { Button } from "@/components/ui/button";
import type { AskJackMessage, AskJackSource, useAskJackChat } from "@/hooks/useAskJackChat";
import type { useFollowAnswer } from "@/hooks/useFollowAnswer";
import { starterQuestions } from "@/lib/askJack";
import type { AskJackPage } from "@/types/askJack";
import { normalizeInternalLinks } from "@/utils/linkTransform";

function Sources({ sources }: { sources: AskJackSource[] }) {
  if (sources.length === 0) return null;
  return (
    <details className="group ml-11 mt-2 text-xs">
      <summary className="flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground">
        <ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" />
        Sources ({sources.length})
      </summary>
      <ul className="mt-2 space-y-1.5 border-l-2 border-muted pl-3">
        {sources.map((source, index) => {
          const title = source.title || `Source ${index + 1}`;
          const url = source.url && normalizeInternalLinks(source.url);
          return (
            <li key={source.id ?? index}>
              {url ? (
                // A new tab, so the bill stays open.
                <a href={url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                  {title}
                  <ExternalLink className="ml-1 inline h-3 w-3" />
                </a>
              ) : (
                title
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Message({
  message,
  onRetry,
  extras,
  actions,
}: {
  message: AskJackMessage;
  onRetry?: () => void;
  /** Under the answer's text, such as a card for what the answer changed. */
  extras?: ReactNode;
  /** Beside the copy button. */
  actions?: ReactNode;
}) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1">
        {message.page && <span className="text-[11px] text-muted-foreground">About {message.page.label}</span>}
        <p className="max-w-[85%] whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-2 text-sm">
          {message.content}
        </p>
      </div>
    );
  }
  return (
    <div data-copy-scope>
      {message.content && (
        <div data-copy-root>
          <ChatMessageBubble
            role="assistant"
            content={message.content}
            isStreaming={message.isStreaming}
            webLinksInNewTab
            className="[&>div:last-child]:min-w-0 break-words"
          />
        </div>
      )}
      {message.isStreaming && !message.content && (
        <StreamingStatus steps={message.steps} startedAt={message.startedAt} />
      )}
      {extras}
      {message.stopped && <p className="mt-2 text-xs text-muted-foreground">You stopped this answer.</p>}
      {message.errorText && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {message.errorText}
        </p>
      )}
      {!message.isStreaming && (
        <>
          <Sources sources={(message.sources ?? []).filter((source) => source.type !== "context_reuse")} />
          <div className="ml-11 mt-1 flex items-center gap-1">
            {message.content && <CopyMessageButton size="sm" />}
            {actions}
            {onRetry && (message.stopped || message.errorText) && (
              <Button type="button" variant="ghost" size="sm" onClick={onRetry} className="h-6 gap-1 px-2 text-xs">
                <RotateCcw className="h-3 w-3" />
                Try again
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * The messages of an Ask JACK chat, or its starter questions while it is
 * empty. Shared by the panel beside a page and the project chat (PIP-1674).
 */
export function AskJackMessageList({
  chat,
  follow,
  page,
  onAsk,
  intro,
  extras,
  actions,
}: {
  chat: ReturnType<typeof useAskJackChat>;
  follow: ReturnType<typeof useFollowAnswer>;
  page: AskJackPage | null;
  onAsk: (question: string) => void;
  intro: string;
  extras?: (message: AskJackMessage) => ReactNode;
  actions?: (message: AskJackMessage) => ReactNode;
}) {
  const { messages, isLoading } = chat;
  return (
    <div
      ref={follow.scroller}
      onScroll={(event) => follow.onScroll(event.currentTarget)}
      className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4"
    >
      {messages.length === 0 ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{intro}</p>
          {starterQuestions(page).map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => onAsk(question)}
              className="block w-full rounded-md border px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
            >
              {question}
            </button>
          ))}
        </div>
      ) : (
        messages.map((message, index) => (
          <Message
            key={message.id}
            message={message}
            onRetry={index === messages.length - 1 && !isLoading ? chat.retry : undefined}
            extras={extras?.(message)}
            actions={actions?.(message)}
          />
        ))
      )}
    </div>
  );
}

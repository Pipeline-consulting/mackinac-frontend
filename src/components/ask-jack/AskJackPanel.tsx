import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ChevronRight, ExternalLink, Eye, PanelRightClose, RotateCcw, SquarePen } from "lucide-react";
import { ChatMessageBubble } from "@/components/chat/ChatMessageBubble";
import { CopyMessageButton } from "@/components/chat/CopyMessageButton";
import { StandardChatInput } from "@/components/chat/StandardChatInput";
import { StreamingStatus } from "@/components/chat/StreamingStatus";
import { Button } from "@/components/ui/button";
import { useAskJack, useAskJackConversation } from "@/contexts/AskJackContext";
import type { AskJackMessage, AskJackSource } from "@/hooks/useAskJackChat";
import { starterQuestions } from "@/lib/askJack";
import { cn } from "@/lib/utils";
import { normalizeInternalLinks } from "@/utils/linkTransform";

/** How close to the end counts as reading along with the answer. */
const FOLLOW_WITHIN_PX = 80;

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

function Message({ message, onRetry }: { message: AskJackMessage; onRetry?: () => void }) {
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
 * The chat beside a page (PIP-1090). It knows what the page shows; the page
 * that renders it decides where it sits.
 */
export function AskJackPanel({ className }: { className?: string }) {
  const { page, setOpen } = useAskJack();
  const chat = useAskJackConversation();
  const { messages, isLoading } = chat;
  const scroller = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  // Keeps up with the answer, unless the reader scrolled up to read.
  useEffect(() => {
    const element = scroller.current;
    if (element && following.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  const ask = (question: string) => {
    following.current = true;
    chat.send(question, page);
  };

  return (
    <section aria-label="Ask JACK" className={cn("flex min-h-0 flex-col bg-background", className)}>
      {/* Room on the right for the bill window's own close button. */}
      <header className="flex shrink-0 items-center gap-1 border-b py-2.5 pl-3 pr-12">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setOpen(false)}
          className="h-8 gap-1 px-2 text-xs lg:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </Button>
        <h2 className="flex-1 pl-1 text-sm font-semibold">Ask JACK</h2>
        {chat.conversationId && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              title="New chat"
              aria-label="New chat"
              onClick={chat.newChat}
            >
              <SquarePen className="h-4 w-4" />
            </Button>
            <Button asChild variant="ghost" size="icon" className="h-8 w-8">
              <Link
                to={`/chat?conversation=${chat.conversationId}`}
                target="_blank"
                title="Open in Chat"
                aria-label="Open in Chat (new tab)"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
            </Button>
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="hidden h-8 w-8 lg:inline-flex"
          title="Hide chat"
          aria-label="Hide chat"
          onClick={() => setOpen(false)}
        >
          <PanelRightClose className="h-4 w-4" />
        </Button>
      </header>

      <div
        ref={scroller}
        onScroll={(event) => {
          const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
          following.current = scrollHeight - scrollTop - clientHeight < FOLLOW_WITHIN_PX;
        }}
        className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4"
      >
        {messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Ask about what is on your screen. JACK can also search Michigan law, staff analyses and Mackinac articles.
            </p>
            {starterQuestions(page).map((question) => (
              <button
                key={question}
                type="button"
                onClick={() => ask(question)}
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
            />
          ))
        )}
      </div>

      <div className="shrink-0 space-y-2 border-t p-3">
        {page && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Eye className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              JACK can see: <span className="font-medium text-foreground">{page.label}</span>
            </span>
          </p>
        )}
        <StandardChatInput
          value={chat.draft}
          onChange={chat.setDraft}
          onSubmit={() => ask(chat.draft)}
          onStop={chat.stop}
          isLoading={isLoading}
          placeholder={
            page?.item.kind === "bill"
              ? "Ask about this bill..."
              : page?.item.kind === "library_doc"
                ? "Ask about this document..."
                : "Ask JACK..."
          }
          showWebSearch
          webSearchEnabled={chat.webSearch}
          onWebSearchToggle={chat.toggleWebSearch}
        />
      </div>
    </section>
  );
}

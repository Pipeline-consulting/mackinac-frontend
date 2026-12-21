import { Link } from "react-router-dom";
import { ArrowLeft, ExternalLink, Eye, PanelRightClose, SquarePen } from "lucide-react";
import { AskJackMessageList } from "@/components/ask-jack/AskJackMessageList";
import { StandardChatInput } from "@/components/chat/StandardChatInput";
import { Button } from "@/components/ui/button";
import { useAskJack, useAskJackConversation } from "@/contexts/AskJackContext";
import { useFollowAnswer } from "@/hooks/useFollowAnswer";
import { cn } from "@/lib/utils";

/**
 * The chat beside a page (PIP-1090). It knows what the page shows; the page
 * that renders it decides where it sits.
 */
export function AskJackPanel({ className }: { className?: string }) {
  const { page, setOpen } = useAskJack();
  const chat = useAskJackConversation();
  const follow = useFollowAnswer(chat.messages);

  const ask = (question: string) => {
    follow.toEnd();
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

      <AskJackMessageList
        chat={chat}
        follow={follow}
        page={page}
        onAsk={ask}
        intro="Ask about what is on your screen. JACK can also search Michigan law, staff analyses and Mackinac articles."
      />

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
          isLoading={chat.isLoading}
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

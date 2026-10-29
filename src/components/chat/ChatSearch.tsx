import { forwardRef, useImperativeHandle } from "react";
import { createPortal } from "react-dom";
import { ChatSearchBar } from "@/components/chat/ChatSearchBar";
import { useChatSearch } from "@/hooks/useChatSearch";

export interface ChatSearchHandle {
  /** Open the search bar and focus its input. */
  open: () => void;
}

interface ChatSearchProps {
  /** The chat column the bar is drawn in and the shortcut belongs to. */
  pane: HTMLElement | null;
  /** False while there is nothing to search (the welcome screen). */
  enabled: boolean;
  /** The open conversation; a different one starts the search at its first match. */
  conversationId?: string;
}

/**
 * Find in conversation (PIP-1419), kept apart from the chat page on purpose:
 * its state changes on every keystroke and every match, and in the page that
 * would re-render every Markdown answer in the chat each time (about 130 ms
 * per change in a 60-turn chat). Here only the bar re-renders.
 *
 * The bar is drawn into `pane` with a portal, so the search keeps its query and
 * position when the pane is rebuilt (the side viewer opening moves the chat to
 * a new element).
 */
export const ChatSearch = forwardRef<ChatSearchHandle, ChatSearchProps>(function ChatSearch(
  { pane, enabled, conversationId },
  ref
) {
  const search = useChatSearch(pane, enabled, conversationId);
  useImperativeHandle(ref, () => ({ open: search.openSearch }), [search.openSearch]);

  if (!pane || !enabled || !search.open) return null;
  return createPortal(
    <ChatSearchBar
      query={search.query}
      onQueryChange={search.setQuery}
      matchCount={search.matchCount}
      capped={search.capped}
      current={search.current}
      onNext={search.next}
      onPrevious={search.previous}
      onClearQuery={search.clearQuery}
      onClose={() => search.close()}
      inputRef={search.inputRef}
    />,
    pane
  );
});

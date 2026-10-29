import type { KeyboardEvent, RefObject } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentSearch } from "@/components/DocumentSearch";

interface ChatSearchBarProps {
  query: string;
  onQueryChange: (query: string) => void;
  matchCount: number;
  /** More matches exist than were counted. */
  capped?: boolean;
  /** Zero-based index of the match the reader is on. */
  current: number;
  onNext: () => void;
  onPrevious: () => void;
  onClearQuery: () => void;
  onClose: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * Find-in-conversation (PIP-1419): the side viewer's search box in a bar over
 * the top of the chat. Enter goes to the next match, Shift+Enter to the
 * previous one, Escape closes.
 */
export function ChatSearchBar({
  query,
  onQueryChange,
  matchCount,
  capped = false,
  current,
  onNext,
  onPrevious,
  onClearQuery,
  onClose,
  inputRef,
}: ChatSearchBarProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter confirms an IME composition; it is not "next".
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    event.preventDefault();
    if (event.shiftKey) onPrevious();
    else onNext();
  };

  return (
    <div
      role="search"
      aria-label="Search this conversation"
      className="absolute left-1/2 top-3 z-[75] flex w-[min(34rem,calc(100%-1.5rem))] -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-background/95 p-2 shadow-lg backdrop-blur"
    >
      <div className="min-w-0 flex-1">
        <DocumentSearch
          searchQuery={query}
          onSearchChange={onQueryChange}
          matchCount={matchCount}
          currentMatch={current}
          onPrevious={onPrevious}
          onNext={onNext}
          onClear={onClearQuery}
          inputRef={inputRef}
          placeholder="Search this chat..."
          onKeyDown={handleKeyDown}
        />
        {capped && query.trim() && (
          <p className="mt-1 px-1 text-xs text-muted-foreground">
            Showing the first {matchCount.toLocaleString()} matches. Try a longer search.
          </p>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="h-8 w-8 shrink-0"
        onClick={onClose}
        aria-label="Close search"
        title="Close (Esc)"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
}

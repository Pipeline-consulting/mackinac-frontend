import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  billDisplayTitle,
  formatBillNumber,
  formatCycleLabel,
  trimFeedCardTitle,
} from "@/data/bills";
import { useBillSuggestions } from "@/hooks/useBillSuggestions";
import type { BillSuggestion } from "@/lib/billSuggestions";
import { cn } from "@/lib/utils";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";

interface BillSearchBarProps {
  value: string;
  onValueChange: (value: string) => void;
  /** A suggested bill was picked, by click or Enter. */
  onSelect: (bill: BillSuggestion) => void;
  /**
   * Enter with no bill highlighted, or the "Show all results" row: search with
   * the text itself. Leave out where only a bill can be picked.
   */
  onSubmit?: (query: string) => void;
  /** The X button. Clears the text when left out. */
  onClear?: () => void;
  /** The session to search; null searches every session. */
  cycle: string | null;
  /** Only sessions before this one, e.g. when picking a prior bill. */
  priorTo?: string;
  excludeBillIds?: readonly string[];
  placeholder?: string;
  autoFocus?: boolean;
  id?: string;
  "aria-label"?: string;
  className?: string;
}

/**
 * Bill search with suggestions (PIP-690): type a bill number ("SB 1") or words
 * from a title, then pick a bill from the list. Arrow keys move through it,
 * Enter picks, Escape closes it. Built to be reused, e.g. by "Link to Prior
 * Bill", which picks a bill instead of searching the feed.
 */
export function BillSearchBar({
  value,
  onValueChange,
  onSelect,
  onSubmit,
  onClear,
  cycle,
  priorTo,
  excludeBillIds,
  placeholder = "Search by bill number or title...",
  autoFocus,
  id,
  "aria-label": ariaLabel = "Search bills",
  className,
}: BillSearchBarProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLElement | null)[]>([]);
  const listId = useId();

  const { suggestions, isSearching, isError, canSuggest } = useBillSuggestions(value, {
    cycle,
    priorTo,
    excludeBillIds,
  });
  const query = value.trim();
  // The last row searches the feed with the text, when the host allows it.
  const showSubmitRow = Boolean(onSubmit && query);
  const optionCount = suggestions.length + (showSubmitRow ? 1 : 0);
  const submitIndex = showSubmitRow ? suggestions.length : -1;
  const showList = open && canSuggest;

  // New text, a new list or a reopened one starts with nothing highlighted, so
  // Enter searches the text. The rows are still the old text's until typing settles.
  useEffect(() => {
    setActiveIndex(-1);
  }, [value, suggestions, showList]);

  useEffect(() => {
    if (activeIndex >= 0) optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  // Escape closes the list only. A dialog around the box (Radix) listens on
  // the document and would close first, so catch the key above it.
  useEffect(() => {
    if (!showList) return;
    const handleEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (!containerRef.current?.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", handleEscape, true);
    return () => window.removeEventListener("keydown", handleEscape, true);
  }, [showList]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const pick = (bill: BillSuggestion) => {
    setOpen(false);
    onSelect(bill);
  };

  const submit = () => {
    setOpen(false);
    onSubmit?.(query);
  };

  const clear = () => {
    setOpen(false);
    if (onClear) onClear();
    else onValueChange("");
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!showList) {
        setOpen(true);
        return;
      }
      if (!optionCount) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((index) =>
        index < 0 && step < 0 ? optionCount - 1 : (index + step + optionCount) % optionCount
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (showList && activeIndex >= 0 && activeIndex < suggestions.length) {
        pick(suggestions[activeIndex]);
      } else if (onSubmit) {
        submit();
      }
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const activeId = activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined;

  return (
    <div ref={containerRef} className={cn("relative", className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
      <Input
        id={id}
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList ? activeId : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        value={value}
        placeholder={placeholder}
        onChange={(event) => {
          onValueChange(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="pl-9 pr-9 h-9 text-sm"
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          aria-label="Clear search"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="Matching bills"
          className="absolute left-0 right-0 top-full mt-1 z-50 max-h-80 overflow-y-auto rounded-md border bg-popover py-1 text-popover-foreground shadow-lg"
        >
          {suggestions.map((bill, index) => {
            const fullTitle = billDisplayTitle(bill.title, bill.description);
            const otherSession = cycle === null || bill.legislative_cycle !== cycle;
            // An ended session gets the same marker as its card and sheet (PIP-1641).
            const pastSession = nonCurrentBill(bill.legislative_cycle);
            return (
              <div
                key={bill.id}
                id={`${listId}-option-${index}`}
                ref={(element) => (optionRefs.current[index] = element)}
                role="option"
                aria-selected={index === activeIndex}
                // Keeps focus in the box, so the click lands before it blurs.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => pick(bill)}
                onMouseMove={() => setActiveIndex(index)}
                className={cn(
                  "flex cursor-pointer items-baseline gap-2 px-3 py-1.5 text-sm",
                  index === activeIndex && "bg-accent text-accent-foreground"
                )}
              >
                <span className="shrink-0 font-medium tabular-nums">
                  {formatBillNumber(bill.bill_type, bill.bill_number)}
                </span>
                {pastSession ? (
                  <NonCurrentBadge marker={pastSession} className="self-center" />
                ) : (
                  otherSession && (
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatCycleLabel(bill.legislative_cycle)}
                    </span>
                  )
                )}
                <span className="min-w-0 truncate text-muted-foreground" title={fullTitle || undefined}>
                  {trimFeedCardTitle(fullTitle) || "Untitled"}
                </span>
              </div>
            );
          })}

          {!suggestions.length && (
            <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
              {isSearching ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching...
                </>
              ) : isError ? (
                "Couldn't load suggestions. Keep typing to try again."
              ) : (
                "No bills match your search"
              )}
            </div>
          )}

          {showSubmitRow && (
            <div
              id={`${listId}-option-${submitIndex}`}
              ref={(element) => (optionRefs.current[submitIndex] = element)}
              role="option"
              aria-selected={activeIndex === submitIndex}
              onMouseDown={(event) => event.preventDefault()}
              onClick={submit}
              onMouseMove={() => setActiveIndex(submitIndex)}
              className={cn(
                "mt-1 flex cursor-pointer items-center gap-2 border-t px-3 py-1.5 text-xs text-muted-foreground",
                activeIndex === submitIndex && "bg-accent text-accent-foreground"
              )}
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Show all results for "{query}"</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

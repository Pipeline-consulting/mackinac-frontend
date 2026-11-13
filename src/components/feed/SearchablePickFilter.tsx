import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { filterByWordStart, toSearchable } from "@/lib/wordSearch";

const ALL_ITEM = "__all__";
const itemValue = (value: string) => `item:${value}`;
const asItself = (value: string) => value;

/**
 * The most rows the list draws at once. A session's list scrolls in full
 * (categories ~1,000, sponsors ~150, committees ~36); a longer one, such as
 * every session's categories (~9,800), shows the rest by typing.
 */
const LIST_LIMIT = 1000;

export interface PickOption {
  /** Passed to `onChange`; also shown and searched, unless `optionLabel` names it. */
  value: string;
  /** Muted text after the name, such as a bill count. */
  detail?: string;
}

export interface SearchablePickFilterProps {
  /** The filter's name: "Official Category". */
  label: string;
  /** The "no filter" row and button text: "All Official Categories". */
  allLabel: string;
  /** What one option is, for messages: "category". */
  noun: string;
  /** And several: "categories". */
  nounPlural: string;
  /** The search box's placeholder. */
  placeholder: string;
  /** Undefined until loaded. */
  options: PickOption[] | undefined;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => void;
  /** Hover, focus or open: start loading the options. */
  onWanted: () => void;
  /** The chosen value, or "all". */
  value: string;
  onChange: (value: string) => void;
  /**
   * What a value is shown and searched as, when that is not the value itself
   * (Committee's `none` reads "No committee"). Used for the button too, so it
   * reads right before the options load. Pass a stable function.
   */
  optionLabel?: (value: string) => string;
  /** For a visible `<Label htmlFor>`; the button names itself either way. */
  id?: string;
  /** Classes for the trigger, to match the controls next to it. */
  className?: string;
  /**
   * Opened from inside a modal (the narrow-screen Filters sheet): the list is
   * modal too, or that modal's scroll lock stops it scrolling.
   */
  modal?: boolean;
}

/**
 * A feed filter over a long list (PIP-1521, PIP-1522): a box to type in over
 * a scrolling list. Typing on the closed button opens it with that letter
 * typed. It opens on the current choice, highlighted and in view.
 */
export function SearchablePickFilter({
  label,
  allLabel,
  noun,
  nounPlural,
  placeholder,
  options,
  isError,
  isFetching,
  onRetry,
  onWanted,
  value,
  onChange,
  optionLabel = asItself,
  id,
  className,
  modal = false,
}: SearchablePickFilterProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // The highlighted row (cmdk's value), so the list can open on the current choice.
  const [active, setActive] = useState(ALL_ITEM);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scrolledRef = useRef(false);

  const details = useMemo(
    () => new Map((options ?? []).map((option) => [option.value, option.detail])),
    [options]
  );
  const searchable = useMemo(
    () => toSearchable((options ?? []).map((option) => option.value), optionLabel),
    [options, optionLabel]
  );
  const matches = useMemo(() => filterByWordStart(searchable, search), [searchable, search]);
  const selected = value !== "all" ? value : null;
  const searching = search.trim() !== "";
  // A long list draws its first rows; the rest are found by typing. The
  // current choice stays listed (and checked) when it is past them, or not in
  // the list at all, such as a sponsor from a link to another session.
  const shown = useMemo(() => {
    const first = matches.slice(0, LIST_LIMIT);
    if (!searching && selected && !first.includes(selected)) return [selected, ...first];
    return first;
  }, [matches, searching, selected]);
  const hiddenCount = matches.length - Math.min(matches.length, LIST_LIMIT);

  const handleOpenChange = (next: boolean, typed = "") => {
    if (next) {
      onWanted();
      setSearch(typed);
      setActive(!typed && selected ? itemValue(selected) : ALL_ITEM);
      scrolledRef.current = false;
    } else {
      setSearch("");
    }
    setOpen(next);
  };

  // Reopened while the list was still closing, the popover keeps its content
  // and does not move focus again, so it would stay on the button: move it to
  // the box.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input || document.activeElement === input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  // Once the list is drawn, bring the current choice into view.
  useEffect(() => {
    if (!open || !options || scrolledRef.current) return;
    scrolledRef.current = true;
    const frame = requestAnimationFrame(() => {
      listRef.current
        ?.querySelector('[cmdk-item][data-selected="true"]')
        ?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, options]);

  const choose = (next: string) => {
    onChange(next);
    handleOpenChange(false);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const letter =
      event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey;
    if (open) {
      // Focus is still on the button (see the effect above): add to the
      // search rather than start it again, and move to the box.
      if (letter || event.key === "ArrowDown") {
        event.preventDefault();
        if (letter) setSearch((current) => current + event.key);
        inputRef.current?.focus();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      handleOpenChange(true);
      return;
    }
    // A letter typed on the closed filter starts the search.
    if (letter) {
      event.preventDefault();
      handleOpenChange(true, event.key);
    }
  };

  return (
    <Popover modal={modal} open={open} onOpenChange={(next) => handleOpenChange(next)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          id={id}
          aria-expanded={open}
          aria-label={label}
          title={selected ? `${label}: ${optionLabel(selected)}` : undefined}
          onPointerEnter={onWanted}
          onFocus={onWanted}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
            className
          )}
        >
          <span className="truncate">{selected ? optionLabel(selected) : allLabel}</span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[min(360px,calc(100vw-2rem))] p-0"
        // The box gets focus with the caret after a letter typed on the button.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          const input = inputRef.current;
          if (!input) return;
          input.focus();
          input.setSelectionRange(input.value.length, input.value.length);
        }}
      >
        {/* Filtered here, by whole words, rather than by cmdk's fuzzy match. */}
        <Command shouldFilter={false} value={active} onValueChange={setActive}>
          <CommandInput
            ref={inputRef}
            value={search}
            onValueChange={setSearch}
            placeholder={placeholder}
            aria-label={`Search ${label.toLowerCase()}`}
            className="h-9 text-xs"
          />
          {/* Always-shown scrollbar, in every browser (Radix draws it). */}
          <ScrollArea
            type="always"
            viewportClassName="max-h-72"
            scrollbarClassName="bg-muted [&>div]:bg-muted-foreground/50"
          >
            <CommandList ref={listRef} className="max-h-none overflow-visible">
              {options ? (
                <>
                  <CommandEmpty className="px-3 py-6 text-center text-xs text-muted-foreground">
                    No {noun} matches &ldquo;{search.trim()}&rdquo;.
                  </CommandEmpty>
                  <CommandGroup>
                    {!searching && (
                      <PickItem
                        itemValue={ALL_ITEM}
                        label={allLabel}
                        checked={!selected}
                        onSelect={() => choose("all")}
                      />
                    )}
                    {shown.map((option) => (
                      <PickItem
                        key={option}
                        itemValue={itemValue(option)}
                        label={optionLabel(option)}
                        detail={details.get(option)}
                        checked={option === selected}
                        onSelect={() => choose(option)}
                      />
                    ))}
                  </CommandGroup>
                  {hiddenCount > 0 && (
                    <p className="px-3 pb-2 pt-1 text-center text-[11px] text-muted-foreground">
                      {hiddenCount.toLocaleString()} more. Type to narrow the list.
                    </p>
                  )}
                </>
              ) : isError && !isFetching ? (
                <div className="space-y-2 px-3 py-4 text-center text-xs text-muted-foreground">
                  <p>Couldn&apos;t load the {nounPlural}.</p>
                  <button
                    type="button"
                    className="font-medium text-foreground underline underline-offset-2"
                    onClick={onRetry}
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading {nounPlural}…
                </div>
              )}
            </CommandList>
          </ScrollArea>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function PickItem({
  itemValue,
  label,
  detail,
  checked,
  onSelect,
}: {
  itemValue: string;
  label: string;
  detail?: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={itemValue} onSelect={onSelect} className="gap-2 text-xs">
      <Check className={cn("h-3.5 w-3.5 shrink-0", checked ? "opacity-100" : "opacity-0")} />
      <span className="min-w-0 flex-1 break-words">{label}</span>
      {detail && <span className="shrink-0 text-[11px] text-muted-foreground">{detail}</span>}
    </CommandItem>
  );
}

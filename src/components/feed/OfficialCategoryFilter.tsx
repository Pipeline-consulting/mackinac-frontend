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
import { useBillImpactAreas } from "@/hooks/useBills";
import {
  ALL_OFFICIAL_CATEGORIES_LABEL,
  OFFICIAL_CATEGORY_LABEL,
  OFFICIAL_CATEGORY_LIST_LIMIT,
  filterOfficialCategories,
  toSearchableCategories,
} from "@/lib/officialCategories";
import { cn } from "@/lib/utils";

const ALL_ITEM = "__all__";
const itemValue = (category: string) => `category:${category}`;

interface OfficialCategoryFilterProps {
  cycle: string;
  /** "Search all sessions" is on: list every session's categories. */
  allSessions: boolean;
  /** The category, or "all". */
  value: string;
  onChange: (value: string) => void;
  /** For a visible `<Label htmlFor>`; without one the button names itself. */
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
 * The feed's Official Category filter (PIP-1521): a box to type in over a
 * scrolling list of every category. Typing on the closed button opens it with
 * that letter typed, where the old menu jumped to the first match. It opens
 * on the current category, as the old menu did.
 */
export function OfficialCategoryFilter({
  cycle,
  allSessions,
  value,
  onChange,
  id,
  className,
  modal = false,
}: OfficialCategoryFilterProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // The highlighted row (cmdk's value), so the list can open on the current category.
  const [active, setActive] = useState(ALL_ITEM);
  // About 1,000 categories (all sessions: ~9,800): read once the filter is
  // wanted (hover, focus or open), not with every feed load.
  const [wanted, setWanted] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const scrolledRef = useRef(false);
  const query = useBillImpactAreas(cycle, { allSessions, enabled: wanted });
  const loaded = query.data;

  const searchable = useMemo(
    () => toSearchableCategories(loaded?.categories ?? []),
    [loaded]
  );
  const matches = useMemo(() => filterOfficialCategories(searchable, search), [searchable, search]);
  const selected = value !== "all" ? value : null;
  const searching = search.trim() !== "";
  // A long list draws its first rows; the rest are found by typing. The
  // current category stays reachable when it is past them.
  const shown = useMemo(() => {
    const first = matches.slice(0, OFFICIAL_CATEGORY_LIST_LIMIT);
    if (!searching && selected && !first.includes(selected) && matches.includes(selected)) {
      return [selected, ...first];
    }
    return first;
  }, [matches, searching, selected]);
  const hiddenCount = matches.length - Math.min(matches.length, OFFICIAL_CATEGORY_LIST_LIMIT);

  const handleOpenChange = (next: boolean, typed = "") => {
    if (next) {
      setWanted(true);
      setSearch(typed);
      setActive(!typed && selected ? itemValue(selected) : ALL_ITEM);
      scrolledRef.current = false;
    } else {
      setSearch("");
    }
    setOpen(next);
  };

  // Once the list is drawn, bring the current category into view.
  useEffect(() => {
    if (!open || !loaded || scrolledRef.current) return;
    scrolledRef.current = true;
    const frame = requestAnimationFrame(() => {
      listRef.current
        ?.querySelector('[cmdk-item][data-selected="true"]')
        ?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [open, loaded]);

  const choose = (next: string) => {
    onChange(next);
    handleOpenChange(false);
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      handleOpenChange(true);
      return;
    }
    // A letter typed on the closed filter starts the search.
    if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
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
          aria-label={id ? undefined : OFFICIAL_CATEGORY_LABEL}
          title={selected ? `${OFFICIAL_CATEGORY_LABEL}: ${selected}` : undefined}
          onPointerEnter={() => setWanted(true)}
          onFocus={() => setWanted(true)}
          onKeyDown={handleTriggerKeyDown}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-xs ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
            className
          )}
        >
          <span className="truncate">{selected ?? ALL_OFFICIAL_CATEGORIES_LABEL}</span>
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
            placeholder={`Type to find an ${OFFICIAL_CATEGORY_LABEL.toLowerCase()}…`}
            aria-label={`Search ${OFFICIAL_CATEGORY_LABEL.toLowerCase()}`}
            className="h-9 text-xs"
          />
          {loaded?.onlyCycle && (
            <p className="border-b px-3 py-1.5 text-[11px] text-muted-foreground">
              Showing {loaded.onlyCycle} categories only.
            </p>
          )}
          {/* Always-shown scrollbar, in every browser (Radix draws it). */}
          <ScrollArea
            type="always"
            viewportClassName="max-h-72"
            scrollbarClassName="bg-muted [&>div]:bg-muted-foreground/50"
          >
            <CommandList ref={listRef} className="max-h-none overflow-visible">
              {loaded ? (
                <>
                  <CommandEmpty className="px-3 py-6 text-center text-xs text-muted-foreground">
                    No category matches &ldquo;{search.trim()}&rdquo;.
                  </CommandEmpty>
                  <CommandGroup>
                    {!searching && (
                      <CategoryItem
                        itemValue={ALL_ITEM}
                        label={ALL_OFFICIAL_CATEGORIES_LABEL}
                        checked={!selected}
                        onSelect={() => choose("all")}
                      />
                    )}
                    {shown.map((category) => (
                      <CategoryItem
                        key={category}
                        itemValue={itemValue(category)}
                        label={category}
                        checked={category === selected}
                        onSelect={() => choose(category)}
                      />
                    ))}
                  </CommandGroup>
                  {hiddenCount > 0 && (
                    <p className="px-3 pb-2 pt-1 text-center text-[11px] text-muted-foreground">
                      {hiddenCount.toLocaleString()} more. Type to narrow the list.
                    </p>
                  )}
                </>
              ) : query.isError && !query.isFetching ? (
                <div className="space-y-2 px-3 py-4 text-center text-xs text-muted-foreground">
                  <p>Couldn&apos;t load the categories.</p>
                  <button
                    type="button"
                    className="font-medium text-foreground underline underline-offset-2"
                    onClick={() => void query.refetch()}
                  >
                    Try again
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-center gap-2 px-3 py-6 text-xs text-muted-foreground">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading categories…
                </div>
              )}
            </CommandList>
          </ScrollArea>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function CategoryItem({
  itemValue,
  label,
  checked,
  onSelect,
}: {
  itemValue: string;
  label: string;
  checked: boolean;
  onSelect: () => void;
}) {
  return (
    <CommandItem value={itemValue} onSelect={onSelect} className="gap-2 text-xs">
      <Check className={cn("h-3.5 w-3.5 shrink-0", checked ? "opacity-100" : "opacity-0")} />
      <span className="min-w-0 flex-1 break-words">{label}</span>
    </CommandItem>
  );
}

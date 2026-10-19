import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Info } from "lucide-react";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  OUT_OF_SCOPE_DEFINITION,
  POSITION_DEFINITIONS,
  PRIORITY_DEFINITIONS,
  PRIORITY_DEFINITIONS_NOTE,
  WATCHING_CONTEXT,
  WATCHING_DEFINITION,
  type BillDefinition,
} from "@/data/billDefinitions";
import { cn } from "@/lib/utils";

const HOVER_CLOSE_DELAY_MS = 150;

interface HelpPopoverProps {
  /** Accessible name when the trigger is the default info icon. */
  label?: string;
  content: ReactNode;
  /** Replaces the info icon, e.g. a badge that explains itself. */
  trigger?: ReactNode;
  triggerClassName?: string;
}

/**
 * Opens on mouse hover, and on click or tap, which keeps it open until the
 * next click or a dismiss (PIP-1327: "hover or click").
 *
 * Inside the clickable feed card: clicks are marked handled (preventDefault)
 * rather than stopped, so BillCard skips them while a backfill row still
 * becomes active; only Enter and Space, the card's own keys, are stopped, so
 * the backfill page's other shortcuts still reach the document.
 */
export function HelpPopover({
  label,
  content,
  trigger,
  triggerClassName,
}: HelpPopoverProps) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const closeTimer = useRef<number>();

  const cancelClose = () => window.clearTimeout(closeTimer.current);
  useEffect(() => cancelClose, []);

  const openOnHover = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    cancelClose();
    setOpen(true);
  };
  const closeAfterHover = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || pinned) return;
    cancelClose();
    closeTimer.current = window.setTimeout(
      () => setOpen(false),
      HOVER_CLOSE_DELAY_MS
    );
  };
  const stopCardKeys = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") e.stopPropagation();
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPinned(false);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={trigger ? undefined : label}
          className={cn(
            !trigger &&
              "inline-flex h-4 w-4 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            triggerClassName
          )}
          onPointerEnter={openOnHover}
          onPointerLeave={closeAfterHover}
          onClick={(e) => {
            // Also skips Radix's own toggle: a hover-opened popover should
            // stay open on click, not close.
            e.preventDefault();
            cancelClose();
            setPinned(!pinned);
            setOpen(!pinned);
          }}
          onKeyDown={stopCardKeys}
        >
          {trigger ?? <Info className="h-3.5 w-3.5" />}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-80 p-3 text-xs leading-relaxed"
        // Focus never moves in, so it must not move to the trigger on close
        // either: a hover-close would pull focus out of a note being typed.
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onPointerEnter={openOnHover}
        onPointerLeave={closeAfterHover}
        onClick={(e) => e.preventDefault()}
      >
        {content}
      </PopoverContent>
    </Popover>
  );
}

function DefinitionLine({
  item,
  context,
}: {
  item: BillDefinition;
  context?: string;
}) {
  return (
    <p>
      <span className="font-semibold text-foreground">{item.term}</span>
      {context ? ` (${context})` : ""}:{" "}
      <span className="text-muted-foreground">{item.definition}</span>
    </p>
  );
}

export function PositionDefinitionsHelp({ className }: { className?: string }) {
  return (
    <HelpPopover
      label="What each position means"
      triggerClassName={className}
      content={
        <div className="space-y-1.5">
          {POSITION_DEFINITIONS.map((item) => (
            <DefinitionLine key={item.value} item={item} />
          ))}
          <div className="border-t pt-1.5">
            <DefinitionLine item={WATCHING_DEFINITION} context={WATCHING_CONTEXT} />
          </div>
        </div>
      }
    />
  );
}

export function PriorityDefinitionsHelp({ className }: { className?: string }) {
  return (
    <HelpPopover
      label="What each priority means"
      triggerClassName={className}
      content={
        <div className="space-y-1.5">
          <p className="text-muted-foreground">{PRIORITY_DEFINITIONS_NOTE}</p>
          {PRIORITY_DEFINITIONS.map((item) => (
            <DefinitionLine key={item.value} item={item} />
          ))}
        </div>
      }
    />
  );
}

export function WatchingDefinitionHelp({ className }: { className?: string }) {
  return (
    <HelpPopover
      label="What Watching means"
      triggerClassName={className}
      content={<DefinitionLine item={WATCHING_DEFINITION} />}
    />
  );
}

/** The "Out of scope" relevance badge, which explains itself on hover or click. */
export function OutOfScopeBadge({
  topics,
  className,
}: {
  topics: string[];
  className?: string;
}) {
  return (
    <HelpPopover
      triggerClassName={cn("cursor-help", className)}
      trigger="Out of scope"
      content={
        <div className="space-y-1.5">
          <DefinitionLine item={OUT_OF_SCOPE_DEFINITION} />
          {topics.length > 0 && (
            <p className="text-muted-foreground">
              Topics on this bill: {topics.join(", ")}.
            </p>
          )}
        </div>
      }
    />
  );
}

import type { ReactNode } from "react";
import {
  Check,
  ChevronDown,
  CircleSlash,
  SignalHigh,
  SignalLow,
  SignalMedium,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  PRIORITY_OPTIONS,
  priorityLabel,
  type BillPriority,
} from "@/data/bills";

/** Outlined, so the filled Position button above it stays the main control. */
const PRIORITY_STYLES: Record<
  BillPriority,
  { button: string; icon: ReactNode }
> = {
  high: {
    button: "bg-red-50 hover:bg-red-100 text-red-700 border-red-200",
    icon: <SignalHigh className="h-3.5 w-3.5" />,
  },
  medium: {
    button: "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200",
    icon: <SignalMedium className="h-3.5 w-3.5" />,
  },
  low: {
    button: "bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200",
    icon: <SignalLow className="h-3.5 w-3.5" />,
  },
  unimportant: {
    button: "bg-white hover:bg-muted/50 text-muted-foreground border-border italic",
    icon: <CircleSlash className="h-3.5 w-3.5" />,
  },
};

const UNSET_STYLE = {
  button: "bg-white hover:bg-muted/50 text-foreground border-border shadow-sm",
  icon: null as ReactNode,
};

interface PrioritySelectProps {
  value: BillPriority | null;
  /**
   * Every pick, the current value too (null clears it): on a tie-barred bill
   * re-picking is how the value is copied to the rest of the package.
   */
  onPick: (priority: BillPriority | null) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Priority on a feed card (PIP-1317), next to Position, so it can be set
 * without opening the bill. Same values as the detail sheet's Priority select,
 * including "Clear priority" back to never triaged.
 */
export function PrioritySelect({
  value,
  onPick,
  disabled = false,
  className,
}: PrioritySelectProps) {
  // Unknown/legacy DB values must not crash the feed, as in PositionSelect.
  const style = (value && PRIORITY_STYLES[value]) || UNSET_STYLE;
  const label = value ? priorityLabel(value) : "Set priority";
  // The button has no room for the field name, so the tooltip carries it.
  const name = value ? `Priority: ${label}` : label;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={name}
          title={name}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:opacity-60",
            style.button,
            className
          )}
        >
          {style.icon}
          <span className="truncate whitespace-nowrap">{label}</span>
          <ChevronDown className="ml-auto h-3 w-3 shrink-0 opacity-80" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44"
        onClick={(e) => e.stopPropagation()}
      >
        {PRIORITY_OPTIONS.map((option) => (
          <DropdownMenuItem
            key={option.value}
            disabled={disabled}
            onClick={(e) => {
              e.stopPropagation();
              onPick(option.value);
            }}
            className="gap-2 cursor-pointer"
          >
            {PRIORITY_STYLES[option.value].icon}
            {option.label}
            {option.value === value && <Check className="ml-auto h-3.5 w-3.5" aria-label="Current" />}
          </DropdownMenuItem>
        ))}
        {value && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={disabled}
              onClick={(e) => {
                e.stopPropagation();
                onPick(null);
              }}
              className="cursor-pointer text-muted-foreground"
            >
              Clear priority
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

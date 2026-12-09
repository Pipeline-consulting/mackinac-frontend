import type { ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Minus,
  ThumbsDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  POSITION_OPTIONS,
  type McppPositionValue,
} from "@/data/bills";
import { useUpsertMcppPosition } from "@/hooks/useMcppPosition";

export const POSITION_STYLES: Record<
  McppPositionValue,
  { button: string; icon: ReactNode; label: string }
> = {
  support: {
    button: "bg-emerald-700 hover:bg-emerald-800 text-white border-transparent dark:bg-emerald-900 dark:hover:bg-emerald-800",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    label: "Support",
  },
  oppose: {
    button: "bg-red-700 hover:bg-red-800 text-white border-transparent dark:bg-red-900 dark:hover:bg-red-800",
    icon: <ThumbsDown className="h-3.5 w-3.5" />,
    label: "Oppose",
  },
  neutral: {
    button: "bg-amber-600 hover:bg-amber-700 text-white border-transparent dark:bg-amber-900 dark:hover:bg-amber-800",
    icon: <Minus className="h-3.5 w-3.5" />,
    label: "Neutral",
  },
  no_position: {
    button: "bg-slate-500 hover:bg-slate-600 text-white border-transparent dark:bg-slate-700 dark:hover:bg-slate-600",
    icon: <CircleDashed className="h-3.5 w-3.5" />,
    label: "No position",
  },
};

const UNSET_STYLE = {
  button:
    "bg-white hover:bg-muted/50 text-foreground border-border shadow-sm dark:bg-card dark:hover:bg-muted/70",
  icon: null as ReactNode,
  label: "Set position",
};

export const OPTION_ICON_BG: Record<McppPositionValue, string> = {
  support: "bg-emerald-700",
  oppose: "bg-red-700",
  neutral: "bg-amber-600",
  no_position: "bg-slate-500",
};

interface PositionSelectProps {
  billId: string;
  value: McppPositionValue | null;
  className?: string;
  /** Compact sizing for feed cards. */
  size?: "sm" | "md";
  /**
   * Handles a pick instead of saving it here, e.g. to offer the bill's
   * tie-barred package first (PIP-1316).
   */
  onPick?: (position: McppPositionValue) => void;
  /** Disables it while a save made through onPick (not tracked here) runs. */
  disabled?: boolean;
}

export function PositionSelect({
  billId,
  value,
  className,
  size = "sm",
  onPick,
  disabled = false,
}: PositionSelectProps) {
  const { mutate, isPending: savingHere } = useUpsertMcppPosition();
  const isPending = savingHere || disabled;
  // Unknown/legacy DB values must not crash the feed (MACKINAC-FRONTEND-7).
  const style = (value && POSITION_STYLES[value]) || UNSET_STYLE;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          disabled={isPending}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:opacity-60",
            size === "sm" ? "h-8 px-2.5 text-xs" : "h-9 px-3 text-sm",
            style.button,
            className
          )}
        >
          {style.icon}
          <span className="truncate">{style.label}</span>
          <ChevronDown
            className={cn(
              "ml-auto shrink-0 opacity-80",
              size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"
            )}
          />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-44"
        onClick={(e) => e.stopPropagation()}
      >
        {POSITION_OPTIONS.map((opt) => {
          const optStyle = POSITION_STYLES[opt.value];
          return (
            <DropdownMenuItem
              key={opt.value}
              disabled={isPending}
              onClick={(e) => {
                e.stopPropagation();
                if (onPick) onPick(opt.value);
                else mutate({ billId, position: opt.value });
              }}
              className="gap-2 cursor-pointer"
            >
              <span
                className={cn(
                  "inline-flex h-5 w-5 items-center justify-center rounded text-white",
                  OPTION_ICON_BG[opt.value]
                )}
              >
                {optStyle.icon}
              </span>
              {opt.label}
              {opt.value === value && <Check className="ml-auto h-3.5 w-3.5" aria-label="Current" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

import type { ReactNode } from "react";
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Eye,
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

const POSITION_STYLES: Record<
  McppPositionValue,
  { button: string; icon: ReactNode; label: string }
> = {
  support: {
    button: "bg-emerald-700 hover:bg-emerald-800 text-white border-transparent",
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
    label: "Support",
  },
  oppose: {
    button: "bg-red-700 hover:bg-red-800 text-white border-transparent",
    icon: <ThumbsDown className="h-3.5 w-3.5" />,
    label: "Oppose",
  },
  watching: {
    button: "bg-blue-700 hover:bg-blue-800 text-white border-transparent",
    icon: <Eye className="h-3.5 w-3.5" />,
    label: "Watching",
  },
  neutral: {
    button: "bg-amber-600 hover:bg-amber-700 text-white border-transparent",
    icon: <Minus className="h-3.5 w-3.5" />,
    label: "Neutral",
  },
  none: {
    button: "bg-slate-500 hover:bg-slate-600 text-white border-transparent",
    icon: <CircleDashed className="h-3.5 w-3.5" />,
    label: "No position",
  },
  unimportant: {
    button: "bg-zinc-700 hover:bg-zinc-800 text-white border-transparent",
    icon: <Ban className="h-3.5 w-3.5" />,
    label: "Unimportant",
  },
};

const UNSET_STYLE = {
  button:
    "bg-white hover:bg-muted/50 text-foreground border-border shadow-sm",
  icon: null as ReactNode,
  label: "Set position",
};

interface PositionSelectProps {
  billId: string;
  value: McppPositionValue | null;
  className?: string;
  /** Compact sizing for feed cards. */
  size?: "sm" | "md";
}

export function PositionSelect({
  billId,
  value,
  className,
  size = "sm",
}: PositionSelectProps) {
  const { mutate, isPending } = useUpsertMcppPosition();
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
          <span>{style.label}</span>
          <ChevronDown
            className={cn(
              "opacity-80",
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
                mutate({ billId, position: opt.value });
              }}
              className="gap-2 cursor-pointer"
            >
              <span
                className={cn(
                  "inline-flex h-5 w-5 items-center justify-center rounded text-white",
                  opt.value === "support" && "bg-emerald-700",
                  opt.value === "oppose" && "bg-red-700",
                  opt.value === "watching" && "bg-blue-700",
                  opt.value === "neutral" && "bg-amber-600",
                  opt.value === "none" && "bg-slate-500",
                  opt.value === "unimportant" && "bg-zinc-700"
                )}
              >
                {optStyle.icon}
              </span>
              {opt.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

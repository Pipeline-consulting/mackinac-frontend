import { format } from "date-fns";
import { Flag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";
import { Card } from "@/components/ui/card";
import {
  DEFAULT_LEGISLATIVE_CYCLE,
  STATUS_BADGE_COLORS,
  formatCycleLabel,
  statusLabel,
  trimFeedCardTitle,
  type BillStatusDb,
} from "@/data/bills";
import type { RadarItem } from "@/hooks/useExpertFlags";
import { cn } from "@/lib/utils";

function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : format(date, "MMM d");
}

interface RadarFlagCardProps {
  item: RadarItem;
  /** Flagged since the expert last opened this tab. */
  isNew: boolean;
  onOpen: (billId: string) => void;
}

/**
 * A bill flagged for the logged-in expert. Nothing is owed on it, so unlike an
 * assignment card there is no waiting or answered state.
 */
export function RadarFlagCard({ item, isNew, onOpen }: RadarFlagCardProps) {
  const flaggedOn = shortDate(item.flaggedAt);
  const status = statusLabel(item.status as BillStatusDb | null);
  // Amber for an ended session; a plain label for any other session that is not
  // the current one, such as the next (PIP-1641).
  const pastSession = nonCurrentBill(item.legislativeCycle);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onOpen(item.billId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(item.billId);
        }
      }}
      className="border-l-4 border-l-amber-400 p-4 transition-colors hover:bg-muted/40 cursor-pointer space-y-2"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-sm font-semibold text-shakespeare-600 shrink-0">
              {item.billNumber}
            </span>
            {pastSession ? (
              <NonCurrentBadge marker={pastSession} />
            ) : (
              item.legislativeCycle !== DEFAULT_LEGISLATIVE_CYCLE && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                  {formatCycleLabel(item.legislativeCycle)}
                </Badge>
              )
            )}
            <h3 className="text-sm font-semibold leading-snug" title={item.title}>
              {trimFeedCardTitle(item.title)}
            </h3>
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
            <Flag className="h-3 w-3 text-amber-700" />
            {item.flaggedBy ? `Flagged for you by ${item.flaggedBy}` : "Flagged for you"}
            {flaggedOn ? ` · ${flaggedOn}` : ""}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {isNew && (
            <span className="rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              New
            </span>
          )}
          <span
            className={cn(
              "rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
              STATUS_BADGE_COLORS[status] || "bg-slate-100 text-slate-600"
            )}
          >
            {status}
          </span>
        </div>
      </div>

      {item.note && (
        <p className="line-clamp-2 text-[12.5px] text-slate-700" title={item.note}>
          <span className="font-medium">Note:</span> {item.note}
        </p>
      )}
    </Card>
  );
}

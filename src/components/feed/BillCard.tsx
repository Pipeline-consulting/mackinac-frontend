import { RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import { PositionSelect } from "@/components/feed/PositionSelect";
import {
  type FeedBill,
  isDummyReintroduction,
  impactAreaBorderClass,
} from "@/data/bills";

interface BillCardProps {
  bill: FeedBill;
  onOpen: (billId: string) => void;
}

const PRIORITY_TEXT: Record<string, string> = {
  high: "text-red-600 font-semibold",
  medium: "text-amber-700 font-medium",
  low: "text-muted-foreground",
};

function isResolution(billType: string): boolean {
  return billType === "HR" || billType === "SR" || billType.endsWith("R");
}

export function BillCard({ bill, onOpen }: BillCardProps) {
  const primaryImpact = bill.impactAreas[0];
  const borderColor = primaryImpact
    ? impactAreaBorderClass(primaryImpact)
    : "border-l-slate-300";
  // TODO: replace with real cross_cycle_links when available
  const showReintroduction = isDummyReintroduction(bill.id);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onOpen(bill.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(bill.id);
        }
      }}
      className={cn(
        "border-l-4 p-4 transition-colors hover:bg-muted/40 cursor-pointer",
        borderColor
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2 flex-wrap mb-1.5">
            {isResolution(bill.billType) ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                {bill.billNumber}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                {bill.billNumber}
              </span>
            )}
            <h3 className="text-sm font-semibold leading-snug">{bill.title}</h3>
          </div>

          {bill.summary && (
            <p className="text-xs text-muted-foreground italic line-clamp-2 mb-2">
              {bill.summary}
            </p>
          )}

          <p className="text-[11px] text-muted-foreground mb-2">
            <span>{bill.sponsor}</span>
            {bill.committee && bill.committee !== "—" && (
              <>
                <span className="mx-1.5">&middot;</span>
                <span>{bill.committee}</span>
              </>
            )}
            <span className="mx-1.5">&middot;</span>
            <span>{bill.statusLabel}</span>
            {bill.priority && (
              <>
                <span className="mx-1.5">&middot;</span>
                <span
                  className={cn(
                    "capitalize",
                    PRIORITY_TEXT[bill.priority] ?? "text-muted-foreground"
                  )}
                >
                  {bill.priority.charAt(0).toUpperCase() + bill.priority.slice(1)}
                </span>
              </>
            )}
          </p>

          {showReintroduction && (
            <span className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-[10px] italic text-muted-foreground">
              <RefreshCw className="h-2.5 w-2.5" />
              Reintroduction
            </span>
          )}
        </div>

        <div className="flex flex-col items-end gap-3 shrink-0">
          <RelevanceBadge
            billId={bill.id}
            score={bill.relevanceScore}
            dataCompleteness={bill.relevanceDataCompleteness}
          />
          <PositionSelect billId={bill.id} value={bill.position} />
        </div>
      </div>
    </Card>
  );
}

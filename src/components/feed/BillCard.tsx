import { format } from "date-fns";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  type FeedBill,
  STATUS_BADGE_COLORS,
  impactAreaBadgeClass,
  impactAreaBorderClass,
} from "@/data/bills";

interface BillCardProps {
  bill: FeedBill;
  onOpen: (billId: string) => void;
}

export function BillCard({ bill, onOpen }: BillCardProps) {
  const primaryImpact = bill.impactAreas[0];
  const borderColor = primaryImpact
    ? impactAreaBorderClass(primaryImpact)
    : "border-l-slate-300";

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
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-shakespeare-600">
            {bill.billNumber}
          </span>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
            {bill.chamber}
          </Badge>
          {bill.committee !== "—" && (
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
              {bill.committee}
            </Badge>
          )}
        </div>
        <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>

      <h3 className="text-sm font-medium line-clamp-2 mb-1">{bill.title}</h3>

      {bill.summary && (
        <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
          {bill.summary}
        </p>
      )}

      <p className="text-[11px] text-muted-foreground/70 mb-3">
        {bill.sponsor}
        {bill.introducedDate && (
          <>
            <span className="mx-1.5">&middot;</span>
            introduced {format(new Date(bill.introducedDate + "T12:00:00"), "MMM d, yyyy")}
          </>
        )}
        {bill.committee !== "—" && (
          <>
            <span className="mx-1.5">&middot;</span>
            {bill.committee}
          </>
        )}
      </p>

      <div className="flex items-center gap-1.5 flex-wrap">
        <span
          className={cn(
            "text-[10px] px-2 py-0.5 rounded-full border font-medium",
            STATUS_BADGE_COLORS[bill.statusLabel] || "bg-slate-100 text-slate-600"
          )}
        >
          {bill.statusLabel}
        </span>
        {bill.impactAreas.slice(0, 2).map((area) => (
          <span
            key={area}
            className={cn(
              "text-[10px] px-2 py-0.5 rounded-full border font-medium max-w-[200px] truncate",
              impactAreaBadgeClass(area)
            )}
            title={area}
          >
            {area}
          </span>
        ))}
        {bill.impactAreas.length > 2 && (
          <span className="text-[10px] text-muted-foreground">
            +{bill.impactAreas.length - 2} more
          </span>
        )}
      </div>
    </Card>
  );
}

import { Eye, Globe, Lock, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import { PositionSelect } from "@/components/feed/PositionSelect";
import {
  DEPARTMENT_LABELS,
  type FeedBill,
  isDummyReintroduction,
  STATUS_BADGE_COLORS,
  impactAreaBadgeClass,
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
            <span className="text-sm font-semibold text-shakespeare-600 shrink-0">
              {bill.billNumber}
            </span>
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
              {bill.chamber}
            </Badge>
            {bill.isWatched && (
              <span
                className="inline-flex items-center gap-0.5 rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700"
                title="Watching"
              >
                <Eye className="h-2.5 w-2.5" />
                Watch
              </span>
            )}
            {bill.isPublished === true && (
              <span
                className="inline-flex items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
                title="Public"
              >
                <Globe className="h-2.5 w-2.5" />
                Public
              </span>
            )}
            {bill.isPublished === false && (
              <span
                className="inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                title="Private"
              >
                <Lock className="h-2.5 w-2.5" />
                Private
              </span>
            )}
            <h3 className="text-sm font-semibold leading-snug">{bill.title}</h3>
          </div>

          {bill.officialDescription && (
            <p className="text-xs text-muted-foreground italic line-clamp-2 mb-2">
              {bill.officialDescription}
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

          <div className="flex items-center gap-1.5 flex-wrap">
            {bill.department && (
              /* Ownership label, so it leads the row. Neutral scheme on purpose
                 — it must not compete with the semantic status colors. */
              <span
                className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-muted text-muted-foreground max-w-[200px] truncate"
                title={`Department: ${DEPARTMENT_LABELS[bill.department]}`}
              >
                {DEPARTMENT_LABELS[bill.department]}
              </span>
            )}
            {(bill.expertName || bill.expertId) && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-slate-900 text-white max-w-[200px] truncate"
                title={
                  bill.expertRequestStatus === "responded"
                    ? `Expert answered: ${bill.expertName ?? "assigned"}`
                    : bill.expertRequestStatus === "pending"
                      ? `Awaiting reply from ${bill.expertName ?? "expert"}`
                      : `Assigned: ${bill.expertName ?? "expert"}`
                }
              >
                {bill.expertName ?? "Expert"}
                {bill.expertRequestStatus === "responded" ? " · answered" : ""}
                {bill.expertRequestStatus === "pending" ? " · awaiting" : ""}
              </span>
            )}
            <span
              className={cn(
                "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                STATUS_BADGE_COLORS[bill.statusLabel] ||
                  "bg-slate-100 text-slate-600"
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

          {showReintroduction && (
            <span className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-[10px] italic text-muted-foreground mt-2">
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
            isExcluded={bill.relevanceExcluded}
            exclusionTopics={bill.relevanceExclusionTopics}
          />
          <PositionSelect billId={bill.id} value={bill.position} />
        </div>
      </div>
    </Card>
  );
}

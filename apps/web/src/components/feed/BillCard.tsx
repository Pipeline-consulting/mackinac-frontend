import { Eye, BookOpen, XCircle } from "lucide-react";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Bill,
  IMPACT_AREA_COLORS,
  IMPACT_AREA_BADGE_COLORS,
} from "@/data/mockBills";

const STATUS_COLORS: Record<string, string> = {
  "Introduced": "bg-slate-100 text-slate-700 border-slate-200",
  "In Committee": "bg-yellow-50 text-yellow-700 border-yellow-200",
  "Passed House": "bg-blue-50 text-blue-700 border-blue-200",
  "Passed Senate": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "Enrolled": "bg-purple-50 text-purple-700 border-purple-200",
  "Signed": "bg-green-50 text-green-700 border-green-200",
};

function getRelevanceColor(score: number) {
  if (score >= 70) return "bg-green-500/10 text-green-700";
  if (score >= 40) return "bg-yellow-500/10 text-yellow-700";
  return "bg-slate-100 text-slate-500";
}

interface BillCardProps {
  bill: Bill;
  onTriageChange: (billId: string, status: Bill["triageStatus"]) => void;
}

export function BillCard({ bill, onTriageChange }: BillCardProps) {
  const borderColor = IMPACT_AREA_COLORS[bill.economicImpactArea] || "border-l-slate-300";
  const isDismissed = bill.triageStatus === "dismiss";

  const handleTriage = (status: Bill["triageStatus"]) => {
    onTriageChange(bill.id, bill.triageStatus === status ? "unreviewed" : status);
  };

  return (
    <Card
      className={cn(
        "border-l-4 p-4 transition-colors hover:bg-muted/40",
        borderColor,
        isDismissed && "opacity-50"
      )}
    >
      {/* Top row: Bill number + chamber + relevance */}
      <div className="flex items-center justify-between gap-3 mb-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-shakespeare-600">
            {bill.billNumber}
          </span>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
            {bill.chamber}
          </Badge>
        </div>
        <span
          className={cn(
            "text-xs font-medium px-2 py-0.5 rounded-full shrink-0",
            getRelevanceColor(bill.relevanceScore)
          )}
        >
          {bill.relevanceScore}% relevant
        </span>
      </div>

      {/* Title */}
      <h3 className="text-sm font-medium line-clamp-2 mb-1">{bill.title}</h3>

      {/* Summary */}
      <p className="text-xs text-muted-foreground line-clamp-2 mb-3">
        {bill.summary}
      </p>

      {/* Metadata row */}
      <p className="text-[11px] text-muted-foreground/70 mb-3">
        {bill.sponsor}
        <span className="mx-1.5">&middot;</span>
        {format(new Date(bill.introducedDate), "MMM d, yyyy")}
        <span className="mx-1.5">&middot;</span>
        {bill.committee}
      </p>

      {/* Bottom row: badges + triage actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={cn(
              "text-[10px] px-2 py-0.5 rounded-full border font-medium",
              STATUS_COLORS[bill.status] || "bg-slate-100 text-slate-600"
            )}
          >
            {bill.status}
          </span>
          <span
            className={cn(
              "text-[10px] px-2 py-0.5 rounded-full border font-medium",
              IMPACT_AREA_BADGE_COLORS[bill.economicImpactArea] || "bg-slate-100 text-slate-600"
            )}
          >
            {bill.economicImpactArea}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <TriageButton
            icon={<Eye className="h-3.5 w-3.5" />}
            label="Watch"
            isActive={bill.triageStatus === "watch"}
            activeColor="text-shakespeare-600 bg-shakespeare-50"
            onClick={() => handleTriage("watch")}
          />
          <TriageButton
            icon={<BookOpen className="h-3.5 w-3.5" />}
            label="Research"
            isActive={bill.triageStatus === "research"}
            activeColor="text-purple-600 bg-purple-50"
            onClick={() => handleTriage("research")}
          />
          <TriageButton
            icon={<XCircle className="h-3.5 w-3.5" />}
            label="Dismiss"
            isActive={bill.triageStatus === "dismiss"}
            activeColor="text-red-500 bg-red-50"
            onClick={() => handleTriage("dismiss")}
          />
        </div>
      </div>
    </Card>
  );
}

interface TriageButtonProps {
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  activeColor: string;
  onClick: () => void;
}

function TriageButton({ icon, label, isActive, activeColor, onClick }: TriageButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          onClick={onClick}
          className={cn(
            "p-1.5 rounded-md transition-colors",
            isActive
              ? activeColor
              : "text-muted-foreground/50 hover:text-muted-foreground hover:bg-muted"
          )}
        >
          {icon}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {isActive ? `Remove ${label.toLowerCase()}` : label}
      </TooltipContent>
    </Tooltip>
  );
}

import { format } from "date-fns";
import { AlertTriangle, LinkIcon, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";
import { Card } from "@/components/ui/card";
import {
  DEFAULT_LEGISLATIVE_CYCLE,
  POSITION_CHIP,
  formatCycleLabel,
  positionLabel,
  priorityLabel,
  trimFeedCardTitle,
} from "@/data/bills";
import type { AssignmentScope, ExpertAssignment } from "@/hooks/useExpertAssignments";
import { daysWaiting, isLinkExpired, waitingLabel } from "@/lib/expertAssignments";
import { cn } from "@/lib/utils";

function shortDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : format(date, "MMM d");
}

function assignedLine(assignment: ExpertAssignment, scope: AssignmentScope): string {
  if (scope === "to-me") {
    return assignment.assignedBy
      ? `Assigned to you by ${assignment.assignedBy}`
      : "Assigned to you";
  }
  if (scope === "all" && assignment.assignedBy) {
    return `${assignment.assignedBy} assigned to ${assignment.expertName}`;
  }
  return `Assigned to ${assignment.expertName}`;
}

interface ExpertAssignmentCardProps {
  assignment: ExpertAssignment;
  /** `by-me`: the viewer made it. `all`: names who made it. `to-me`: the viewer is the expert. */
  scope: AssignmentScope;
  onOpen: (billId: string) => void;
}

export function ExpertAssignmentCard({
  assignment,
  scope,
  onOpen,
}: ExpertAssignmentCardProps) {
  const outstanding = assignment.state === "outstanding";
  // The expert can no longer answer from the email; only a new send fixes it.
  const linkExpired = outstanding && isLinkExpired(assignment.linkExpiresAt);
  const waiting = waitingLabel(daysWaiting(assignment.requestedAt));
  const assignedOn = shortDate(assignment.requestedAt);
  const answeredOn = assignment.respondedAt ? shortDate(assignment.respondedAt) : "";
  // Amber for an ended session; a plain label for any other session that is not
  // the current one, such as the next (PIP-1641).
  const pastSession = nonCurrentBill(assignment.legislativeCycle);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={() => onOpen(assignment.billId)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen(assignment.billId);
        }
      }}
      className={cn(
        "border-l-4 p-4 transition-colors hover:bg-muted/40 cursor-pointer space-y-2",
        outstanding ? "border-l-amber-400" : "border-l-emerald-500"
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2 flex-wrap">
            <span className="text-sm font-semibold text-shakespeare-600 shrink-0">
              {assignment.billNumber}
            </span>
            {pastSession ? (
              <NonCurrentBadge marker={pastSession} />
            ) : (
              assignment.legislativeCycle !== DEFAULT_LEGISLATIVE_CYCLE && (
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
                  {formatCycleLabel(assignment.legislativeCycle)}
                </Badge>
              )
            )}
            <h3
              className="text-sm font-semibold leading-snug"
              title={assignment.title}
            >
              {trimFeedCardTitle(assignment.title)}
            </h3>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {assignedLine(assignment, scope)}
            {assignedOn ? ` · ${assignedOn}` : ""}
          </p>
        </div>

        <span
          className={cn(
            "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
            outstanding
              ? "border-amber-200 bg-amber-50 text-amber-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          )}
        >
          {outstanding ? waiting : `Answered${answeredOn ? ` ${answeredOn}` : ""}`}
        </span>
      </div>

      {assignment.note && (
        <p
          className="line-clamp-2 text-[12.5px] text-slate-700"
          title={assignment.note}
        >
          <span className="font-medium">Note:</span> {assignment.note}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        {assignment.aiPosition && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800"
            title={assignment.aiBasis ?? undefined}
          >
            <Sparkles className="h-3 w-3" />
            AI suggests {positionLabel(assignment.aiPosition)}
          </span>
        )}
        {assignment.responsePosition && (
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              POSITION_CHIP[assignment.responsePosition]
            )}
          >
            {scope === "to-me" ? "You: " : "Expert: "}
            {positionLabel(assignment.responsePosition)}
          </span>
        )}
        {assignment.responsePriority && (
          <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            Priority: {priorityLabel(assignment.responsePriority)}
          </span>
        )}
        {outstanding && assignment.emailError && scope !== "to-me" && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900"
            title="The assignment email could not be sent. Open the bill to resend it."
          >
            <AlertTriangle className="h-3 w-3" />
            Email not delivered
          </span>
        )}
        {linkExpired && (
          <span
            className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-900"
            title={
              scope === "to-me"
                ? "The link in your email has expired. Ask for the bill to be sent again."
                : "The expert's email link has expired, so they cannot reply. Cancel and assign the bill again to send a new one."
            }
          >
            <LinkIcon className="h-3 w-3" />
            Reply link expired
          </span>
        )}
      </div>

      {assignment.responseReasoning && (
        <p className="line-clamp-2 text-[12.5px] text-slate-600">
          {assignment.responseReasoning}
        </p>
      )}
    </Card>
  );
}

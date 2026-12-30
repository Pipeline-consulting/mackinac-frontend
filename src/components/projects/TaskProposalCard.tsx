import { Check, ListChecks, Loader2, Repeat, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

export type TaskRecurrence = "daily" | "weekly" | "monthly";

export interface TaskProposal {
  name: string;
  taskType: "document" | "resource_finder";
  prompt: string;
  outputInstructions?: string;
  isRecurring: boolean;
  recurrence: TaskRecurrence;
  /** `closed`: drafted in an earlier visit, so it can no longer be approved here. */
  status: "pending" | "approving" | "approved" | "rejected" | "closed";
  errorMessage?: string;
}

/** A task JACK drafted in the project chat, for the user to approve or reject. */
export function TaskProposalCard({
  proposal,
  onChange,
  onApprove,
  onReject,
}: {
  proposal: TaskProposal;
  onChange: (updates: Partial<TaskProposal>) => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const pending = proposal.status === "pending";
  return (
    <div className="ml-11 mt-2 rounded-md border border-blue-200 bg-blue-50 p-3 dark:border-blue-900/40 dark:bg-blue-950/30">
      <div className="flex items-start gap-2">
        <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">Proposed task</span>
            <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
              {proposal.taskType === "document" ? "Document" : "Resource finder"}
            </span>
            {proposal.isRecurring && (
              <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-blue-800 dark:bg-blue-900/60 dark:text-blue-200">
                <Repeat className="h-2.5 w-2.5" />
                {proposal.recurrence}
              </span>
            )}
          </div>
          <p className="mt-1 break-words text-sm font-medium text-blue-950 dark:text-blue-100">{proposal.name}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-blue-900/80 dark:text-blue-200/80">
            {proposal.prompt}
          </p>
          {pending && (
            <div className="mt-3 space-y-2 rounded-md bg-white/40 p-2 dark:bg-blue-900/20">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Repeat className="h-3.5 w-3.5 text-blue-700 dark:text-blue-300" />
                  <span className="text-xs font-medium text-blue-900 dark:text-blue-100">Recurring</span>
                </div>
                <Switch
                  checked={proposal.isRecurring}
                  onCheckedChange={(checked) => onChange({ isRecurring: checked })}
                  aria-label="Recurring"
                />
              </div>
              {proposal.isRecurring && (
                <div className="space-y-1.5">
                  <Select
                    value={proposal.recurrence}
                    onValueChange={(value) => onChange({ recurrence: value as TaskRecurrence })}
                  >
                    <SelectTrigger className="h-7 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-blue-900/70 dark:text-blue-200/70">
                    Runs at 9:00 AM Eastern. The first run will also start now on approve.
                  </p>
                </div>
              )}
            </div>
          )}
          {proposal.errorMessage && (
            <p className="mt-2 text-xs text-red-700 dark:text-red-300">{proposal.errorMessage}</p>
          )}
          <div className="mt-3 flex items-center gap-2">
            {pending && (
              <>
                <Button size="sm" className="h-7 px-3 text-xs" onClick={onApprove}>
                  {proposal.isRecurring ? "Approve & schedule" : "Approve & run"}
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-3 text-xs" onClick={onReject}>
                  Reject
                </Button>
              </>
            )}
            {proposal.status === "approving" && (
              <span className="inline-flex items-center gap-1.5 text-xs text-blue-900 dark:text-blue-200">
                <Loader2 className="h-3 w-3 animate-spin" />
                Creating task…
              </span>
            )}
            {proposal.status === "approved" && (
              <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-300">
                <Check className="h-3.5 w-3.5" />
                {proposal.isRecurring ? "Recurring task saved — first run started" : "Task created and running"}
              </span>
            )}
            {proposal.status === "rejected" && (
              <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <X className="h-3.5 w-3.5" />
                Rejected
              </span>
            )}
            {proposal.status === "closed" && (
              <span className="text-xs text-muted-foreground">
                Drafted in an earlier visit. Ask again to get a new draft, or check the Tasks tab.
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

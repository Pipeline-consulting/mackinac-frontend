import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  POSITION_CHIP,
  positionLabel,
  priorityLabel,
  type DbBillExpertRequest,
} from "@/data/bills";
import {
  useCancelExpertRequest,
  useSendExpertRequest,
} from "@/hooks/useExpertRequest";
import { cn } from "@/lib/utils";

interface ExpertResponseCardProps {
  billId: string;
  request: DbBillExpertRequest;
  className?: string;
}

export function ExpertResponseCard({
  billId,
  request,
  className,
}: ExpertResponseCardProps) {
  const cancel = useCancelExpertRequest();
  const resend = useSendExpertRequest();

  if (request.status === "pending") {
    const sent = request.email_sent_at
      ? new Date(request.email_sent_at)
      : new Date(request.requested_at);
    const sentLabel = Number.isNaN(sent.getTime())
      ? ""
      : sent.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        });

    return (
      <div className={cn("flex flex-col gap-3 bg-background p-4", className)}>
        <div className="text-[10.5px] font-bold uppercase tracking-wide text-foreground">
          Expert · {request.expert_name}
        </div>
        <p className="text-sm text-muted-foreground">
          Awaiting a reply{sentLabel ? ` · sent ${sentLabel}` : ""}.
        </p>
        {request.email_error && (
          <div className="space-y-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-800 dark:bg-amber-950/40">
            <p className="text-xs text-amber-900 dark:text-amber-200">
              The email could not be sent. The request is saved — you can try
              again.
            </p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              disabled={resend.isPending}
              onClick={() => resend.mutate({ billId, resend: true })}
            >
              {resend.isPending && (
                <Loader2 className="mr-1 h-3 w-3 animate-spin" />
              )}
              Resend email
            </Button>
          </div>
        )}
        <button
          type="button"
          className="self-start text-xs font-medium text-muted-foreground hover:text-foreground"
          disabled={cancel.isPending}
          onClick={() =>
            cancel.mutate({ billId, requestId: request.id })
          }
        >
          {cancel.isPending ? "Cancelling…" : "Cancel request"}
        </button>
      </div>
    );
  }

  const responsePriorityLabel = request.response_priority
    ? priorityLabel(request.response_priority)
    : null;

  return (
    <div className={cn("flex flex-col gap-2.5 bg-background p-4", className)}>
      <div className="text-[10.5px] font-bold uppercase tracking-wide text-foreground">
        Expert · {request.expert_name}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {request.response_position && (
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              POSITION_CHIP[request.response_position]
            )}
          >
            {positionLabel(request.response_position)}
          </span>
        )}
        {responsePriorityLabel && (
            <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            Priority: {responsePriorityLabel}
          </span>
        )}
      </div>
      {request.response_reasoning && (
        <p className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-300">
          {request.response_reasoning}
        </p>
      )}
    </div>
  );
}

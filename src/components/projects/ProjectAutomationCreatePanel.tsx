import { useState } from "react";
import { Check, ExternalLink, FileText, Globe, Loader2, ThumbsDown, ThumbsUp, Trash2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { CitationHoverCard } from "@/components/chat/CitationHoverCard";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { AutomationRun } from "./ProjectAutomationsTab";

interface ProjectAutomationCreatePanelProps {
  run: AutomationRun;
  onSaveAsRecurring: (runId: string, period: "daily" | "weekly" | "monthly") => void;
  onRerun?: (runId: string) => void;
  onModifyAndRun?: (runId: string) => void;
  onApproveResource: (runId: string, resourceId: string) => void;
  onRejectResource: (runId: string, resourceId: string) => void;
  onOpenResource?: (runId: string, resourceId: string) => void;
  activeResourceId?: string;
  onApproveDocument?: (runId: string) => void | Promise<void>;
  onRejectDocument?: (runId: string) => void | Promise<void>;
  onDelete: (runId: string) => void;
  onClose: () => void;
  isLoadingOutcome?: boolean;
}

export function ProjectAutomationCreatePanel({
  run,
  onSaveAsRecurring,
  onRerun,
  onModifyAndRun,
  onApproveResource,
  onRejectResource,
  onOpenResource,
  activeResourceId,
  onApproveDocument,
  onRejectDocument,
  onDelete,
  onClose,
  isLoadingOutcome = false,
}: ProjectAutomationCreatePanelProps) {
  const isInFlight = run.status === "queued" || run.status === "running";
  const hasOutcome = Boolean(run.outcomeId);
  const outcomeStatus = run.outcomeStatus;
  const [showRecurringDialog, setShowRecurringDialog] = useState(false);
  const [recurringPeriod, setRecurringPeriod] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  return (
    <>
      <div className="flex flex-col h-full">
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-border px-4 h-[52px]">
          <span className="truncate text-lg font-semibold">{run.name}</span>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0 shrink-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
          <section className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Prompt</p>
            <p className="text-sm leading-relaxed">{run.prompt}</p>
          </section>

          <section className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Outcome</p>
              {isLoadingOutcome && !isInFlight && (
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading outcome…
                </span>
              )}
              {isInFlight && (
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {run.status === "queued" ? "Queued" : "Researching…"}
                </span>
              )}
              {run.status === "failed" && (
                <span className="text-[11px] text-destructive">Failed</span>
              )}
              {outcomeStatus === "approved" && (
                <span className="text-[11px] text-emerald-600">Approved</span>
              )}
              {outcomeStatus === "rejected" && (
                <span className="text-[11px] text-muted-foreground">Rejected</span>
              )}
            </div>

            {run.error && (
              <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                {run.error}
              </p>
            )}

            {run.summary && !isInFlight && (
              <p className="text-sm text-muted-foreground leading-relaxed">{run.summary}</p>
            )}

            {run.type === "document" && (
              isInFlight ? (
                <p className="text-sm text-muted-foreground">Draft in progress…</p>
              ) : hasOutcome ? (
                <div className="space-y-3">
                  {run.outcomeDocumentTitle && (
                    <div className="flex items-center gap-2 text-sm font-medium">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{run.outcomeDocumentTitle}</span>
                    </div>
                  )}
                  {run.documentContent && (
                    <DocumentLinkWrapper className="prose prose-sm max-w-none rounded-md border border-border bg-muted/20 p-3 text-sm">
                      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
                        a: ({ children, href, ...props }) => {
                          const linkTitle = String(children) || href || '';
                          return (
                            <CitationHoverCard title={linkTitle} url={href}>
                              <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>
                            </CitationHoverCard>
                          );
                        }
                      }}>
                        {run.documentContent}
                      </ReactMarkdown>
                    </DocumentLinkWrapper>
                  )}
                  {outcomeStatus === "pending_approval" && (onApproveDocument || onRejectDocument) && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        {onApproveDocument && (
                          <Button
                            size="sm"
                            onClick={() => onApproveDocument(run.id)}
                            className="gap-1.5"
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                            Add to project
                          </Button>
                        )}
                        {onRejectDocument && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => onRejectDocument(run.id)}
                            className="gap-1.5"
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        )}
                      </div>
                      {(onRerun || onModifyAndRun) && (
                        <div className="flex items-center gap-2">
                          {onRerun && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onRerun(run.id)}
                            >
                              Re-run
                            </Button>
                          )}
                          {onModifyAndRun && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => onModifyAndRun(run.id)}
                            >
                              Modify &amp; Run
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  {outcomeStatus !== "pending_approval" && (onRerun || onModifyAndRun) && (
                    <div className="flex items-center gap-2 pt-1">
                      {onRerun && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onRerun(run.id)}
                        >
                          Re-run
                        </Button>
                      )}
                      {onModifyAndRun && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onModifyAndRun(run.id)}
                        >
                          Modify &amp; Run
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No document generated yet.</p>
              )
            )}

            {run.type === "resource_finder" && (
              <div className="space-y-2">
                {(run.foundResources ?? []).length === 0 && (
                  isInFlight ? (
                    <p className="text-sm text-muted-foreground">Searching for resources…</p>
                  ) : (
                    <p className="text-sm text-muted-foreground">No resources found.</p>
                  )
                )}
                {(run.foundResources ?? []).map((resource) => {
                  const canPreview = Boolean(onOpenResource && resource.url);
                  const isActive = activeResourceId === resource.id;
                  return (
                    <div
                      key={resource.id}
                      role={canPreview ? "button" : undefined}
                      tabIndex={canPreview ? 0 : undefined}
                      onClick={
                        canPreview
                          ? () => onOpenResource!(run.id, resource.id)
                          : undefined
                      }
                      onKeyDown={
                        canPreview
                          ? (e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                onOpenResource!(run.id, resource.id);
                              }
                            }
                          : undefined
                      }
                      className={cn(
                        "flex items-start gap-2 rounded-md border px-3 py-2 transition-colors",
                        canPreview && "cursor-pointer hover:bg-muted/50",
                        isActive && "border-primary/60 bg-muted/60",
                        resource.status === "rejected" && "opacity-40"
                      )}
                      title={canPreview ? "Open preview" : undefined}
                    >
                      <Globe className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">{resource.title}</p>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {resource.url}
                        </p>
                        {resource.description && (
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                            {resource.description}
                          </p>
                        )}
                        {resource.archiveStatus === "failed" && (
                          <p className="mt-0.5 text-[10px] text-amber-600">
                            Preview unavailable — opens on click
                          </p>
                        )}
                      </div>
                      {resource.url && (
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-center h-6 w-6 rounded text-muted-foreground hover:text-foreground hover:bg-muted transition-colors shrink-0"
                          title="Open in new tab"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {resource.status === "pending" && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onApproveResource(run.id, resource.id);
                            }}
                            className="flex items-center justify-center h-6 w-6 rounded text-emerald-600 hover:bg-emerald-50 transition-colors"
                            title="Add to resources"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRejectResource(run.id, resource.id);
                            }}
                            className="flex items-center justify-center h-6 w-6 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/5 transition-colors"
                            title="Reject"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                      {resource.status === "approved" && (
                        <span className="text-[10px] text-emerald-600 shrink-0 pt-0.5">Added</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3 flex justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
          <Button size="sm" onClick={() => setShowRecurringDialog(true)}>
            Save as recurring
          </Button>
        </div>
      </div>

      <Dialog open={showRecurringDialog} onOpenChange={setShowRecurringDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save as recurring</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This task will run at 9:00 AM Eastern Time on your chosen schedule.
          </p>
          <div className="space-y-2">
            <Label>Frequency</Label>
            <Select
              value={recurringPeriod}
              onValueChange={(v) => setRecurringPeriod(v as "daily" | "weekly" | "monthly")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRecurringDialog(false)}>Cancel</Button>
            <Button onClick={() => { onSaveAsRecurring(run.id, recurringPeriod); setShowRecurringDialog(false); }}>
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { setShowDeleteConfirm(false); onDelete(run.id); }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Loader2,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { DocumentLinkWrapper } from "@/components/DocumentLinkWrapper";
import { CitationHoverCard } from "@/components/chat/CitationHoverCard";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  tasksApi,
  type TaskOutcomeRecord,
  type TaskRunRecord,
} from "@/lib/tasksApi";
import type { RecurringAutomation } from "./ProjectAutomationsTab";

interface RecurringEditPanelProps {
  recurring: RecurringAutomation;
  projectId: string;
  onUpdate: (id: string, updates: Partial<Pick<RecurringAutomation, "name" | "prompt" | "period">>) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

const RUN_HISTORY_POLL_MS = 8000;

function formatRunTimestamp(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatNextRun(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function RunStatusIcon({ status }: { status: TaskRunRecord["status"] }) {
  if (status === "queued" || status === "running") {
    return <Loader2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 animate-spin" />;
  }
  if (status === "failed") {
    return <Zap className="h-3.5 w-3.5 shrink-0 text-destructive/70" />;
  }
  return <Zap className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />;
}

interface RunHistoryRowProps {
  run: TaskRunRecord;
  outcome?: TaskOutcomeRecord;
  expanded: boolean;
  onToggle: () => void;
}

function RunHistoryRow({ run, outcome, expanded, onToggle }: RunHistoryRowProps) {
  const timestamp = run.started_at || run.created_at;
  const document = outcome?.document_payload ?? null;
  const resources = outcome?.resources_payload ?? [];
  const citations = outcome?.citations ?? [];
  const isInFlight = run.status === "queued" || run.status === "running";

  const statusLabel: string =
    run.status === "queued"
      ? "Queued"
      : run.status === "running"
      ? "Running"
      : run.status === "failed"
      ? "Failed"
      : "Completed";

  return (
    <div className="rounded-md border border-border/60">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left hover:bg-muted/50 rounded-md"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}
        <RunStatusIcon status={run.status} />
        <span className="text-xs flex-1 truncate">{formatRunTimestamp(timestamp)}</span>
        <span
          className={cn(
            "text-[11px] shrink-0",
            run.status === "failed" ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {statusLabel}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-border/60 px-2.5 py-2.5 space-y-2.5">
          {run.error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
              {run.error}
            </p>
          )}

          {isInFlight && !outcome && (
            <p className="text-xs text-muted-foreground">Run is still in progress…</p>
          )}

          {!isInFlight && !outcome && run.status === "completed" && (
            <p className="text-xs text-muted-foreground">No outcome recorded for this run.</p>
          )}

          {outcome?.summary && (
            <p className="text-xs leading-relaxed text-muted-foreground">{outcome.summary}</p>
          )}

          {document && (
            <div className="space-y-1.5">
              {document.title && (
                <div className="flex items-center gap-1.5 text-xs font-medium">
                  <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{document.title}</span>
                </div>
              )}
              {document.content && (
                <DocumentLinkWrapper className="prose prose-sm max-w-none rounded-md border border-border bg-muted/20 p-2.5 text-xs">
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
                    {document.content}
                  </ReactMarkdown>
                </DocumentLinkWrapper>
              )}
            </div>
          )}

          {resources.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Resources
              </p>
              <div className="space-y-1.5">
                {resources.map((resource, idx) => (
                  <div
                    key={`${run.id}-resource-${idx}`}
                    className="flex items-start gap-2 rounded-md border px-2.5 py-1.5"
                  >
                    <Globe className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">
                        {resource.title || resource.url || "Untitled"}
                      </p>
                      {resource.url && (
                        <a
                          href={resource.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block truncate text-[11px] text-muted-foreground hover:text-foreground"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {resource.url}
                        </a>
                      )}
                      {resource.description && (
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                          {resource.description}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {citations.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Citations
              </p>
              <ul className="space-y-1">
                {citations.map((citation, idx) => (
                  <li key={`${run.id}-citation-${idx}`} className="text-[11px] truncate">
                    {citation.url ? (
                      <CitationHoverCard title={citation.title || citation.url} url={citation.url}>
                        <a
                          href={citation.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-muted-foreground hover:text-foreground"
                        >
                          {citation.title || citation.url}
                        </a>
                      </CitationHoverCard>
                    ) : (
                      <span className="text-muted-foreground">{citation.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RecurringEditPanel({
  recurring,
  projectId,
  onUpdate,
  onDelete,
  onClose,
}: RecurringEditPanelProps) {
  const [name, setName] = useState(recurring.name);
  const [prompt, setPrompt] = useState(recurring.prompt);
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">(recurring.period);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [runs, setRuns] = useState<TaskRunRecord[]>([]);
  const [outcomesByRunId, setOutcomesByRunId] = useState<Record<string, TaskOutcomeRecord>>({});
  const [isLoadingRuns, setIsLoadingRuns] = useState(true);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  // Track the latest fetch so a stale response from a slow request can't
  // overwrite a newer one (e.g. switching between recurring tasks quickly).
  const fetchSeqRef = useRef(0);

  const refreshRunHistory = useCallback(async () => {
    if (!projectId || !recurring.id) return;
    const seq = ++fetchSeqRef.current;
    try {
      const [runRows, outcomeRows] = await Promise.all([
        tasksApi.listTaskRuns(projectId, recurring.id),
        tasksApi.listTaskOutcomes(projectId, recurring.id),
      ]);
      if (seq !== fetchSeqRef.current) return;

      const outcomeMap: Record<string, TaskOutcomeRecord> = {};
      for (const outcome of outcomeRows) {
        if (outcome.task_run_id) outcomeMap[outcome.task_run_id] = outcome;
      }
      setRuns(runRows);
      setOutcomesByRunId(outcomeMap);
    } catch (error) {
      console.error("Failed to load recurring run history", error);
    } finally {
      if (seq === fetchSeqRef.current) {
        setIsLoadingRuns(false);
      }
    }
  }, [projectId, recurring.id]);

  useEffect(() => {
    setIsLoadingRuns(true);
    setExpandedRunId(null);
    void refreshRunHistory();
  }, [refreshRunHistory]);

  // Poll while the panel is open so freshly-fired pg_cron runs show up
  // without requiring a manual refresh. Polling stops when the component
  // unmounts (i.e. the panel closes).
  useEffect(() => {
    if (!projectId || !recurring.id) return;
    const interval = setInterval(() => {
      void refreshRunHistory();
    }, RUN_HISTORY_POLL_MS);
    return () => clearInterval(interval);
  }, [projectId, recurring.id, refreshRunHistory]);

  const sortedRuns = useMemo(() => {
    return [...runs].sort((a, b) => {
      const aTs = a.started_at || a.created_at || "";
      const bTs = b.started_at || b.created_at || "";
      return bTs.localeCompare(aTs);
    });
  }, [runs]);

  const handleToggleRun = useCallback((runId: string) => {
    setExpandedRunId((prev) => (prev === runId ? null : runId));
  }, []);

  return (
    <>
      <div className="flex flex-col h-full">
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-border px-4 h-[52px]">
          <span className="truncate text-lg font-semibold">{name || recurring.name}</span>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-7 w-7 p-0 shrink-0">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Frequency</Label>
            <Select value={period} onValueChange={(v) => setPeriod(v as "daily" | "weekly" | "monthly")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">Runs at 9:00 AM Eastern Time.</p>
            {recurring.nextRunAt ? (
              <p className="text-[11px] text-muted-foreground">
                Next run: {formatNextRun(recurring.nextRunAt)}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Prompt</Label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="min-h-[140px] text-sm"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Run history</Label>
              {isLoadingRuns ? (
                <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading…
                </span>
              ) : sortedRuns.length > 0 ? (
                <span className="text-[11px] text-muted-foreground">
                  {sortedRuns.length} {sortedRuns.length === 1 ? "run" : "runs"}
                </span>
              ) : null}
            </div>

            {!isLoadingRuns && sortedRuns.length === 0 && (
              <p className="rounded-md border border-dashed border-border/60 bg-muted/20 px-3 py-3 text-xs text-muted-foreground">
                No runs yet.
                {recurring.nextRunAt
                  ? ` Next run: ${formatNextRun(recurring.nextRunAt)}.`
                  : ""}
              </p>
            )}

            {sortedRuns.length > 0 && (
              <div className="space-y-1.5">
                {sortedRuns.map((run) => (
                  <RunHistoryRow
                    key={run.id}
                    run={run}
                    outcome={outcomesByRunId[run.id]}
                    expanded={expandedRunId === run.id}
                    onToggle={() => handleToggleRun(run.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-border px-4 py-3 flex justify-between">
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive hover:text-destructive"
            onClick={() => setShowDeleteConfirm(true)}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Remove
          </Button>
          <Button
            size="sm"
            onClick={() => {
              onUpdate(recurring.id, {
                name: name.trim() || recurring.name,
                prompt: prompt.trim() || recurring.prompt,
                period,
              });
              onClose();
            }}
          >
            Save
          </Button>
        </div>
      </div>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove recurring task?</AlertDialogTitle>
            <AlertDialogDescription>This will stop it from running automatically.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { setShowDeleteConfirm(false); onDelete(recurring.id); onClose(); }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

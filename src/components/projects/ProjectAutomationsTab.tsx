import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, MoreHorizontal, Plus, RefreshCw, Search, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface FoundResource {
  id: string;
  url: string;
  title: string;
  description?: string;
  status: "pending" | "approved" | "rejected";
  archiveId?: string;
  archiveStatus?: "pending" | "success" | "failed";
}

export type AutomationRunStatus = "queued" | "running" | "completed" | "failed";
export type AutomationOutcomeStatus = "pending_approval" | "approved" | "rejected";

export interface AutomationRun {
  id: string;
  name: string;
  prompt: string;
  type: "document" | "resource_finder";
  createdAt: string;
  status?: AutomationRunStatus;
  summary?: string;
  error?: string | null;
  outcomeId?: string;
  outcomeStatus?: AutomationOutcomeStatus;
  documentContent?: string;
  outcomeDocumentId?: string;
  outcomeDocumentTitle?: string;
  foundResources?: FoundResource[];
  citations?: Array<{ title: string; url: string }>;
}

export interface RecurringAutomation {
  id: string;
  name: string;
  prompt: string;
  type: "document" | "resource_finder";
  period: "daily" | "weekly" | "monthly";
  nextRunAt?: string | null;
}

const PERIOD_LABELS: Record<string, string> = {
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

const TYPE_LABELS: Record<string, string> = {
  document: "Doc",
  resource_finder: "Resources",
};

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function formatNextRun(iso?: string | null) {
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

interface ProjectAutomationsTabProps {
  runs: AutomationRun[];
  recurringAutomations: RecurringAutomation[];
  onCreateAutomation: () => void;
  onOpenRun: (run: AutomationRun) => void;
  onRerun: (runId: string) => void;
  onModifyAndRun: (runId: string) => void;
  onOpenRecurring: (recurring: RecurringAutomation) => void;
  onSetRecurring: (runId: string, period: "daily" | "weekly" | "monthly") => void;
  onDeleteRecurring: (id: string) => void;
  page?: number;
  pageSize?: number;
  totalCount?: number;
  onPageChange?: (page: number) => void;
  isPaging?: boolean;
}

// Produce a page list like [0, 1, '...', 5, 6, 7, '...', 20] centered on current.
function buildPageNumbers(current: number, total: number): Array<number | "gap"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i);
  }
  const pages: Array<number | "gap"> = [];
  const pushUnique = (v: number | "gap") => {
    if (pages[pages.length - 1] !== v) pages.push(v);
  };
  pushUnique(0);
  if (current > 3) pushUnique("gap");
  for (let p = Math.max(1, current - 1); p <= Math.min(total - 2, current + 1); p++) {
    pushUnique(p);
  }
  if (current < total - 4) pushUnique("gap");
  pushUnique(total - 1);
  return pages;
}

export function ProjectAutomationsTab({
  runs,
  recurringAutomations,
  onCreateAutomation,
  onOpenRun,
  onRerun,
  onModifyAndRun,
  onOpenRecurring,
  onSetRecurring,
  onDeleteRecurring,
  page = 0,
  pageSize = 25,
  totalCount,
  onPageChange,
  isPaging = false,
}: ProjectAutomationsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");

  const filteredRuns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return runs;
    return runs.filter(
      (r) => r.name.toLowerCase().includes(q) || r.prompt.toLowerCase().includes(q)
    );
  }, [runs, searchQuery]);

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 flex items-center gap-2 px-4 pt-4 pb-2">
        <div className="relative flex-1 min-w-0">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search tasks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Button size="icon" className="h-9 w-9 shrink-0" onClick={onCreateAutomation}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <div className="shrink-0">
        <div className="grid px-4 py-1 text-[11px] font-semibold text-muted-foreground/60 uppercase tracking-wide" style={{ gridTemplateColumns: "minmax(0,1fr) 3.5rem 3.5rem 1.5rem" }}>
          <span>Name</span>
          <span className="text-right">Type</span>
          <span className="text-right">Date</span>
          <span />
        </div>
        <div className="mx-4 border-b border-border/50" />
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {recurringAutomations.length > 0 && (
          <>
            <p className="px-4 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Recurring
            </p>
            {recurringAutomations.map((r) => (
              <div
                key={r.id}
                className="group grid items-center h-7 px-4 hover:bg-muted/60 cursor-pointer text-xs rounded-sm"
                style={{ gridTemplateColumns: "minmax(0,1fr) 3.5rem 3.5rem 1.5rem" }}
                onClick={() => onOpenRecurring(r)}
                title={r.nextRunAt ? `Next run: ${formatNextRun(r.nextRunAt)}` : undefined}
              >
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  <RefreshCw className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                  <span className="truncate">{r.name}</span>
                </div>
                <span className="text-right text-muted-foreground/60">{PERIOD_LABELS[r.period]}</span>
                <span className="text-right text-muted-foreground/60">{formatNextRun(r.nextRunAt)}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <button className="flex items-center justify-center opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground rounded transition-opacity">
                      <MoreHorizontal className="h-3.5 w-3.5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="text-xs">
                    <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onOpenRecurring(r); }}>
                      Edit
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={(e) => { e.stopPropagation(); onDeleteRecurring(r.id); }}
                    >
                      Remove recurring
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            <p className="px-4 pt-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              History
            </p>
          </>
        )}

        {filteredRuns.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted-foreground">No tasks yet</p>
        ) : (
          filteredRuns.map((run) => (
            <div
              key={run.id}
              className="group grid items-center h-7 px-4 hover:bg-muted/60 cursor-pointer text-xs rounded-sm"
              style={{ gridTemplateColumns: "minmax(0,1fr) 3.5rem 3.5rem 1.5rem" }}
              onClick={() => onOpenRun(run)}
            >
              <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                {run.status === "queued" || run.status === "running" ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60 animate-spin" />
                ) : run.status === "failed" ? (
                  <Zap className="h-3.5 w-3.5 shrink-0 text-destructive/70" />
                ) : (
                  <Zap className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                )}
                <span className="truncate">{run.name}</span>
              </div>
              <span className="text-right text-muted-foreground/60">{TYPE_LABELS[run.type]}</span>
              <span className="text-right text-muted-foreground/60">{formatDate(run.createdAt)}</span>
              <DropdownMenu>
                <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                  <button className="flex items-center justify-center opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground rounded transition-opacity">
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="text-xs">
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onRerun(run.id); }}>
                    Re-run
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onModifyAndRun(run.id); }}>
                    Modify &amp; Run
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger>Set as recurring</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onSetRecurring(run.id, "daily"); }}>
                        Daily
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onSetRecurring(run.id, "weekly"); }}>
                        Weekly
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={(e) => { e.stopPropagation(); onSetRecurring(run.id, "monthly"); }}>
                        Monthly
                      </DropdownMenuItem>
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))
        )}
      </div>

      {typeof totalCount === "number" && totalCount > pageSize && (
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 py-2 border-t border-border/50 text-[11px] text-muted-foreground">
          <span>
            {isPaging ? (
              <span className="inline-flex items-center gap-1">
                <Loader2 className="h-3 w-3 animate-spin" />
                Loading…
              </span>
            ) : (
              (() => {
                const start = page * pageSize + 1;
                const end = Math.min((page + 1) * pageSize, totalCount);
                return `Showing ${start}-${end} of ${totalCount}`;
              })()
            )}
          </span>
          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              disabled={page <= 0 || isPaging || !onPageChange}
              onClick={() => onPageChange?.(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            {buildPageNumbers(page, Math.max(1, Math.ceil(totalCount / pageSize))).map((p, i) =>
              p === "gap" ? (
                <span key={`gap-${i}`} className="px-1 text-muted-foreground/60">
                  …
                </span>
              ) : (
                <Button
                  key={p}
                  variant={p === page ? "default" : "ghost"}
                  size="sm"
                  className="h-6 min-w-6 px-1.5 text-[11px]"
                  disabled={isPaging || !onPageChange}
                  onClick={() => onPageChange?.(p)}
                >
                  {p + 1}
                </Button>
              )
            )}
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0"
              disabled={
                isPaging ||
                !onPageChange ||
                (page + 1) * pageSize >= totalCount
              }
              onClick={() => onPageChange?.(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

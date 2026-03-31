import { useMemo, useState } from "react";
import { Check, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import type { AutomationEditorValues } from "@/components/projects/ProjectAutomationCreatePanel";

interface ProjectAutomationsTabProps {
  automations: AutomationEditorValues[];
  onCreateAutomation?: () => void;
  onOpenAutomation?: (automation: AutomationEditorValues) => void;
  onViewReadyReviewDocument?: () => void;
  onViewReadyReviewEmail?: () => void;
  onMarkAutomationDone?: (automationId: string) => void;
}

const KANBAN_COLUMNS: {
  status: "in_queue" | "in_process" | "ready_review";
  label: string;
}[] = [
  { status: "in_queue", label: "In Queue" },
  { status: "in_process", label: "In Process" },
  { status: "ready_review", label: "Ready Review" },
];

const READY_REVIEW_EXAMPLES = [
  {
    id: "sample-review-document",
    title: "Weekly Legislative Watch Brief",
    summary: "Generated policy brief is ready for final review and approval.",
    linkLabel: "View document",
    href: "data:text/plain;charset=utf-8,Weekly%20Legislative%20Watch%20Brief%0A%0A- Summary%20of%20new%20proposed%20rules%0A- Fiscal%20impact%20notes%0A- Recommended%20follow-up%20actions",
  },
  {
    id: "sample-review-email",
    title: "Policy Update Digest Email",
    summary: "Prepared email draft is ready for a quick content and tone check.",
    linkLabel: "View email",
    href: "mailto:research-team@mackinac.org?subject=Policy%20Update%20Digest&body=Here%20is%20the%20latest%20automation-generated%20digest%20for%20review.",
  },
];

export function ProjectAutomationsTab({
  automations,
  onCreateAutomation,
  onOpenAutomation,
  onViewReadyReviewDocument,
  onViewReadyReviewEmail,
  onMarkAutomationDone,
}: ProjectAutomationsTabProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [rerunTargetName, setRerunTargetName] = useState<string | null>(null);
  const [rerunPrompt, setRerunPrompt] = useState("");
  const [dismissedSampleReviewIds, setDismissedSampleReviewIds] = useState<string[]>([]);

  const filteredAutomations = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return automations;

    return automations.filter((automation) => {
      return (
        automation.name.toLowerCase().includes(normalized) ||
        automation.prompt.toLowerCase().includes(normalized)
      );
    });
  }, [automations, searchQuery]);

  const groupedAutomations = useMemo(
    () =>
      KANBAN_COLUMNS.map((column) => ({
        ...column,
        items: filteredAutomations.filter((automation) => (automation.status || "in_queue") === column.status),
      })),
    [filteredAutomations]
  );
  const visibleReadyReviewExamples = useMemo(
    () => READY_REVIEW_EXAMPLES.filter((item) => !dismissedSampleReviewIds.includes(item.id)),
    [dismissedSampleReviewIds]
  );

  const getNextProgressDate = (automation: AutomationEditorValues): Date | null => {
    if (automation.triggerType === "document_updated") {
      return null;
    }
    const every = Math.max(1, Number(automation.scheduleEvery || "1"));
    const [h, m] = (automation.scheduleTime || "09:00").split(":");
    const hour = Number(h || 9);
    const minute = Number(m || 0);
    const now = new Date();

    if (automation.schedulePeriod === "once") {
      const next = new Date(now);
      next.setHours(hour, minute, 0, 0);
      if (next <= now) {
        next.setDate(next.getDate() + 1);
      }
      return next;
    }

    if (automation.schedulePeriod === "hour") {
      const next = new Date(now);
      next.setHours(next.getHours() + every, 0, 0, 0);
      return next;
    }

    if (automation.schedulePeriod === "day") {
      const next = new Date(now);
      next.setHours(hour, minute, 0, 0);
      while (next <= now) {
        next.setDate(next.getDate() + every);
      }
      return next;
    }

    if (automation.schedulePeriod === "week") {
      const dayMap: Record<string, number> = {
        sunday: 0,
        monday: 1,
        tuesday: 2,
        wednesday: 3,
        thursday: 4,
        friday: 5,
        saturday: 6,
      };
      const targetDay = dayMap[(automation.scheduleDayOfWeek || "monday").toLowerCase()] ?? 1;
      const next = new Date(now);
      next.setHours(hour, minute, 0, 0);
      const delta = (targetDay - next.getDay() + 7) % 7;
      next.setDate(next.getDate() + delta);
      while (next <= now) {
        next.setDate(next.getDate() + every * 7);
      }
      return next;
    }

    if (automation.schedulePeriod === "month") {
      const day = Math.max(1, Math.min(31, Number(automation.scheduleDayOfMonth || "1")));
      const next = new Date(now.getFullYear(), now.getMonth(), 1, hour, minute, 0, 0);
      const setDay = () => {
        const daysInMonth = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate();
        next.setDate(Math.min(day, daysInMonth));
      };
      setDay();
      while (next <= now) {
        next.setMonth(next.getMonth() + every, 1);
        setDay();
      }
      return next;
    }

    return null;
  };

  const openRerunModal = (name: string) => {
    setRerunTargetName(name);
    setRerunPrompt("");
  };

  return (
    <>
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">Automations</h2>
          <Button size="sm" className="h-8 px-3 text-sm" onClick={onCreateAutomation}>
            <Plus className="h-4 w-4 mr-1.5" />
            New
          </Button>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search automations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          {groupedAutomations.map((column) => (
            <div key={column.status} className="rounded-xl border border-border bg-muted/20 p-3">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold">{column.label}</h3>
                <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted-foreground">
                  {column.status === "ready_review" && column.items.length === 0
                    ? visibleReadyReviewExamples.length
                    : column.items.length}
                </span>
              </div>

              {column.status === "ready_review" && column.items.length === 0 ? (
                <div className="space-y-2">
                  {visibleReadyReviewExamples.map((item) => (
                    <Card key={item.id}>
                      <CardContent className="p-3 space-y-2">
                        <p className="text-sm font-medium line-clamp-2">{item.title}</p>
                        <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{item.summary}</p>
                        {item.linkLabel === "View document" ? (
                          <button
                            type="button"
                            onClick={onViewReadyReviewDocument}
                            className="inline-block pt-0.5 text-xs font-medium text-primary hover:underline"
                          >
                            {item.linkLabel}
                          </button>
                        ) : item.linkLabel === "View email" ? (
                          <button
                            type="button"
                            onClick={onViewReadyReviewEmail}
                            className="inline-block pt-0.5 text-xs font-medium text-primary hover:underline"
                          >
                            {item.linkLabel}
                          </button>
                        ) : (
                          <a
                            href={item.href}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block pt-0.5 text-xs font-medium text-primary hover:underline"
                          >
                            {item.linkLabel}
                          </a>
                        )}
                        <div className="pt-1 grid grid-cols-2 gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => {
                              setDismissedSampleReviewIds((current) => [...current, item.id]);
                              toast.success("Done");
                            }}
                          >
                            <Check className="h-3.5 w-3.5 mr-1.5" />
                            It's done
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => openRerunModal(item.title)}
                          >
                            Rerun
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : column.items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-background p-4 text-center text-xs text-muted-foreground">
                  No automations
                </div>
              ) : (
                <div className="space-y-2.5">
                  {column.items.map((automation) => {
                    const nextProgressDate =
                      column.status === "in_queue" ? getNextProgressDate(automation) : null;
                    const reviewHref = `data:text/plain;charset=utf-8,${encodeURIComponent(
                      `${automation.name}\n\n${automation.prompt || "No output details available yet."}`
                    )}`;
                    return (
                      <Card
                        key={automation.id || `${automation.name}-${automation.updatedAt || "automation"}`}
                        className={column.status === "in_queue" ? "cursor-pointer transition-colors hover:bg-muted/20" : undefined}
                        onClick={column.status === "in_queue" ? () => onOpenAutomation?.(automation) : undefined}
                      >
                        <CardContent className="p-3 space-y-2">
                          <p className="text-sm font-medium line-clamp-2">{automation.name}</p>
                          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                            {automation.prompt || "No instructions added yet."}
                          </p>
                          {column.status === "in_queue" && nextProgressDate && (
                            <div className="pt-1 text-xs text-muted-foreground space-y-0.5">
                              <p>
                                Due{" "}
                                {nextProgressDate.toLocaleString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                })}{" "}
                                at{" "}
                                {nextProgressDate.toLocaleString(undefined, {
                                  hour: "numeric",
                                  hour12: true,
                                }).replace(" ", "").toLowerCase()}
                              </p>
                              <p className="pt-0.5 text-primary">Edit</p>
                            </div>
                          )}
                        {column.status === "in_queue" &&
                          !nextProgressDate &&
                          automation.triggerType === "document_updated" && (
                            <div className="pt-1 text-xs text-muted-foreground space-y-0.5">
                              <p>
                                Waiting for updates to{" "}
                                <span className="font-medium text-foreground">
                                  {automation.triggerDocumentTarget || "selected document"}
                                </span>
                              </p>
                              <p className="pt-0.5 text-primary">Edit</p>
                            </div>
                          )}
                          {column.status === "ready_review" && (
                            <>
                              <a
                                href={reviewHref}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block pt-0.5 text-xs font-medium text-primary hover:underline"
                              >
                                View output
                              </a>
                              <div className="pt-1 grid grid-cols-2 gap-2">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => {
                                    if (!automation.id) return;
                                    onMarkAutomationDone?.(automation.id);
                                    toast.success("Done");
                                  }}
                                >
                                  <Check className="h-3.5 w-3.5 mr-1.5" />
                                  It's done
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => openRerunModal(automation.name)}
                                >
                                  Rerun
                                </Button>
                              </div>
                            </>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <Dialog open={!!rerunTargetName} onOpenChange={(open) => !open && setRerunTargetName(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Re-run automation</DialogTitle>
            <DialogDescription>
              {rerunTargetName ? `Describe what should change for "${rerunTargetName}".` : "Describe what should change."}
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={rerunPrompt}
            onChange={(event) => setRerunPrompt(event.target.value)}
            placeholder="Example: Focus only on energy policy updates and shorten to 5 bullet points."
            className="min-h-[120px] text-sm"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRerunTargetName(null)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setRerunTargetName(null);
                setRerunPrompt("");
              }}
            >
              Re-run
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

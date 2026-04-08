import { useEffect, useMemo, useRef, useState } from "react";
import { FilePenLine, FilePlus2, FileText, Mail, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { SystemAgent } from "@/types";

function getAutomationName(userName?: string) {
  const fallbackName = "Researcher";
  const firstName = userName?.trim().split(/\s+/)[0] || fallbackName;

  if (firstName.endsWith("s")) {
    return `${firstName}' Automation`;
  }

  return `${firstName}'s Automation`;
}

interface ProjectAutomationCreatePanelProps {
  onSave: (values: AutomationEditorValues) => void;
  onDelete?: () => void;
  initialValues?: AutomationEditorValues;
  availableDocuments?: string[];
}

export type ToolType = "email" | "document" | "resource" | "update_document";

export interface AutomationEditorValues {
  id?: string;
  status?: "in_queue" | "in_process" | "ready_review" | "done";
  name: string;
  hasTrigger: boolean;
  triggerType?: "time" | "document_updated";
  triggerDocumentTarget?: string;
  scheduleEvery: string;
  schedulePeriod: string;
  scheduleDayOfWeek?: string;
  scheduleDayOfMonth?: string;
  scheduleTime?: string;
  mergeTags?: string[];
  agentPersona: string;
  agentTask: string;
  agentGoal: string;
  prompt: string;
  tools: ToolType[];
  emailRecipient: string;
  emailSubject: string;
  emailNotes: string;
  documentTitle: string;
  documentType: string;
  documentDetails: string;
  resourceType?: string;
  resourceCount?: string;
  resourceNotes?: string;
  updateDocumentTarget?: string;
  updateDocumentInstructions?: string;
  updatedAt?: string;
}

const TOOL_OPTIONS: { type: ToolType; label: string; Icon: typeof Mail }[] = [
  { type: "email", label: "Send email", Icon: Mail },
  { type: "document", label: "Create document", Icon: FileText },
  { type: "resource", label: "Add resource", Icon: FilePlus2 },
  { type: "update_document", label: "Update document", Icon: FilePenLine },
];

const MERGE_TAG_OPTIONS = ["MCL", "Code", "All Sources"];

const extractMergeTagsFromPrompt = (value: string): string[] => {
  return MERGE_TAG_OPTIONS.filter((tag) => value.includes(`{{${tag}}}`));
};

export function ProjectAutomationCreatePanel({
  onSave,
  onDelete,
  initialValues,
  availableDocuments = [],
}: ProjectAutomationCreatePanelProps) {
  const { user } = useAuth();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [agents, setAgents] = useState<SystemAgent[]>([]);

  useEffect(() => {
    api.getSystemAdminAgents().then((data) => setAgents(data || [])).catch(() => {});
  }, []);
  const [scheduleEvery, setScheduleEvery] = useState(initialValues?.scheduleEvery ?? "1");
  const [schedulePeriod, setSchedulePeriod] = useState(initialValues?.schedulePeriod ?? "day");
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(initialValues?.scheduleDayOfWeek ?? "monday");
  const [scheduleDayOfMonth, setScheduleDayOfMonth] = useState(initialValues?.scheduleDayOfMonth ?? "1");
  const [scheduleTime, setScheduleTime] = useState(initialValues?.scheduleTime ?? "09:00");
  const [triggerType, setTriggerType] = useState<"time" | "document_updated">(initialValues?.triggerType ?? "time");
  const [triggerDocumentTarget, setTriggerDocumentTarget] = useState(initialValues?.triggerDocumentTarget ?? "");
  const [agentPersona, setAgentPersona] = useState(initialValues?.agentPersona ?? "");
  const [agentTask, setAgentTask] = useState(initialValues?.agentTask ?? "");
  const [agentGoal, setAgentGoal] = useState(initialValues?.agentGoal ?? "");
  const [prompt, setPrompt] = useState(initialValues?.prompt ?? "");
  const [tools, setTools] = useState<ToolType[]>(initialValues?.tools ?? []);
  const [activeToolModal, setActiveToolModal] = useState<ToolType | null>(null);

  const [emailRecipient, setEmailRecipient] = useState(initialValues?.emailRecipient ?? "");
  const [emailSubject, setEmailSubject] = useState(initialValues?.emailSubject ?? "");
  const [emailNotes, setEmailNotes] = useState(initialValues?.emailNotes ?? "");

  const [documentTitle, setDocumentTitle] = useState(initialValues?.documentTitle ?? "");
  const [documentType, setDocumentType] = useState(initialValues?.documentType ?? "Policy memo");
  const [documentDetails, setDocumentDetails] = useState(initialValues?.documentDetails ?? "");
  const [resourceType, setResourceType] = useState(initialValues?.resourceType ?? "All resources");
  const [resourceCount, setResourceCount] = useState(initialValues?.resourceCount ?? "10");
  const [resourceNotes, setResourceNotes] = useState(initialValues?.resourceNotes ?? "");
  const [updateDocumentTarget, setUpdateDocumentTarget] = useState(initialValues?.updateDocumentTarget ?? "");
  const [updateDocumentInstructions, setUpdateDocumentInstructions] = useState(
    initialValues?.updateDocumentInstructions ?? ""
  );

  const defaultAutomationName = useMemo(() => getAutomationName(user?.name), [user?.name]);
  const searchableDocumentOptions = useMemo(
    () => Array.from(new Set(availableDocuments.map((item) => item.trim()).filter(Boolean))),
    [availableDocuments]
  );
  const [automationName, setAutomationName] = useState(initialValues?.name ?? defaultAutomationName);
  const [isEditingAutomationName, setIsEditingAutomationName] = useState(false);
  const automationNameInputRef = useRef<HTMLInputElement>(null);
  const promptInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (initialValues) {
      setAutomationName(initialValues.name);
      setScheduleEvery(initialValues.scheduleEvery);
      setSchedulePeriod(initialValues.schedulePeriod);
      setScheduleDayOfWeek(initialValues.scheduleDayOfWeek ?? "monday");
      setScheduleDayOfMonth(initialValues.scheduleDayOfMonth ?? "1");
      setScheduleTime(initialValues.scheduleTime ?? "09:00");
      setTriggerType(initialValues.triggerType ?? "time");
      setTriggerDocumentTarget(initialValues.triggerDocumentTarget ?? "");
      setAgentPersona(initialValues.agentPersona ?? "");
      setAgentTask(initialValues.agentTask ?? "");
      setAgentGoal(initialValues.agentGoal ?? "");
      setPrompt(initialValues.prompt);
      setTools(initialValues.tools);
      setEmailRecipient(initialValues.emailRecipient);
      setEmailSubject(initialValues.emailSubject);
      setEmailNotes(initialValues.emailNotes);
      setDocumentTitle(initialValues.documentTitle);
      setDocumentType(initialValues.documentType);
      setDocumentDetails(initialValues.documentDetails);
      setResourceType(initialValues.resourceType ?? "All resources");
      setResourceCount(initialValues.resourceCount ?? "10");
      setResourceNotes(initialValues.resourceNotes ?? "");
      setUpdateDocumentTarget(initialValues.updateDocumentTarget ?? "");
      setUpdateDocumentInstructions(initialValues.updateDocumentInstructions ?? "");
      return;
    }

    setAutomationName(defaultAutomationName);
    setScheduleEvery("1");
    setSchedulePeriod("day");
    setScheduleDayOfWeek("monday");
    setScheduleDayOfMonth("1");
    setScheduleTime("09:00");
    setTriggerType("time");
    setTriggerDocumentTarget("");
    setAgentPersona("");
    setAgentTask("");
    setAgentGoal("");
    setPrompt("");
    setTools([]);
    setEmailRecipient("");
    setEmailSubject("");
    setEmailNotes("");
    setDocumentTitle("");
    setDocumentType("Policy memo");
    setDocumentDetails("");
    setResourceType("All resources");
    setResourceCount("10");
    setResourceNotes("");
    setUpdateDocumentTarget("");
    setUpdateDocumentInstructions("");
  }, [defaultAutomationName, initialValues]);

  useEffect(() => {
    if (isEditingAutomationName) {
      automationNameInputRef.current?.focus();
      automationNameInputRef.current?.select();
    }
  }, [isEditingAutomationName]);

  const handleAddTool = (toolType: ToolType) => {
    setTools((current) => [...current, toolType]);
    setActiveToolModal(toolType);
  };

  const handleRemoveToolAtIndex = (indexToRemove: number) => {
    const toolToRemove = tools[indexToRemove];
    setTools((current) => current.filter((_, index) => index !== indexToRemove));
    if (activeToolModal === toolToRemove) {
      setActiveToolModal(null);
    }
  };

  const handleSaveClick = () => {
    const composedPrompt = [
      agentPersona.trim() ? `You are ${agentPersona.trim()}.` : "",
      agentTask.trim() ? `When triggered, you will: ${agentTask.trim()}` : "",
      agentGoal.trim() ? `Your goal is: ${agentGoal.trim()}` : "",
      prompt.trim(),
    ].filter(Boolean).join("\n\n");
    const detectedMergeTags = extractMergeTagsFromPrompt(composedPrompt);
    onSave({
      id: initialValues?.id,
      name: automationName.trim() || defaultAutomationName,
      hasTrigger: true,
      triggerType,
      triggerDocumentTarget,
      scheduleEvery,
      schedulePeriod,
      scheduleDayOfWeek,
      scheduleDayOfMonth,
      scheduleTime,
      mergeTags: detectedMergeTags,
      agentPersona,
      agentTask,
      agentGoal,
      prompt: composedPrompt,
      tools,
      emailRecipient,
      emailSubject,
      emailNotes,
      documentTitle,
      documentType,
      documentDetails,
      resourceType,
      resourceCount,
      resourceNotes,
      updateDocumentTarget,
      updateDocumentInstructions,
    });
  };



  const insertMergeTag = (tag: string) => {
    const token = `{{${tag}}}`;
    const textarea = promptInputRef.current;
    if (!textarea) {
      setAgentTask((current) => (current ? `${current} ${token}` : token));
      return;
    }

    const start = textarea.selectionStart ?? agentTask.length;
    const end = textarea.selectionEnd ?? start;
    const next = `${agentTask.slice(0, start)}${token}${agentTask.slice(end)}`;
    setAgentTask(next);

    requestAnimationFrame(() => {
      textarea.focus();
      const caret = start + token.length;
      textarea.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-4 -mt-3 border-b border-border bg-background px-4 md:-mx-6 md:-mt-4 md:px-6">
        <div className="flex h-[52px] items-center gap-3">
          {isEditingAutomationName ? (
            <Input
              ref={automationNameInputRef}
              value={automationName}
              onChange={(event) => setAutomationName(event.target.value)}
              onBlur={() => {
                if (!automationName.trim()) {
                  setAutomationName(defaultAutomationName);
                }
                setIsEditingAutomationName(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (!automationName.trim()) {
                    setAutomationName(defaultAutomationName);
                  }
                  setIsEditingAutomationName(false);
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setAutomationName(defaultAutomationName);
                  setIsEditingAutomationName(false);
                }
              }}
              className="h-9 max-w-md text-lg font-semibold"
              aria-label="Automation name"
            />
          ) : (
            <button
              type="button"
              className="truncate text-left text-lg font-semibold hover:text-primary transition-colors"
              onClick={() => setIsEditingAutomationName(true)}
              title="Click to edit automation name"
            >
              {automationName}
            </button>
          )}
        </div>
      </div>

      <section className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Trigger</Label>
        <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">When</span>
            <select
              value={triggerType}
              onChange={(event) => setTriggerType(event.target.value as "time" | "document_updated")}
              className="h-7 rounded-md border border-input bg-background px-2 text-xs"
              aria-label="Trigger type"
            >
              <option value="time">Choose a time</option>
              <option value="document_updated">Document updated</option>
            </select>
            {triggerType === "document_updated" && (
              <select
                value={triggerDocumentTarget}
                onChange={(event) => setTriggerDocumentTarget(event.target.value)}
                className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                aria-label="Trigger document target"
              >
                <option value="">All documents</option>
                {searchableDocumentOptions.map((docTitle) => (
                  <option key={docTitle} value={docTitle}>{docTitle}</option>
                ))}
              </select>
            )}
            {triggerType === "time" && (
              <>
                <span className="text-xs text-muted-foreground">{schedulePeriod === "once" ? "Once" : "Every"}</span>
                {schedulePeriod !== "once" && (
                  <Input
                    value={scheduleEvery}
                    onChange={(event) => setScheduleEvery(event.target.value)}
                    className="h-7 w-16 text-xs"
                    inputMode="numeric"
                    aria-label="Schedule interval"
                  />
                )}
            <select
              value={schedulePeriod}
              onChange={(event) => setSchedulePeriod(event.target.value)}
              className="h-7 rounded-md border border-input bg-background px-2 text-xs"
              aria-label="Schedule period"
            >
              <option value="once">Once</option>
              <option value="hour">Hour</option>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
            {(schedulePeriod === "once" || schedulePeriod === "day" || schedulePeriod === "week" || schedulePeriod === "month") && (
              <>
                {schedulePeriod === "week" && (
                  <>
                    <span className="text-xs text-muted-foreground">on</span>
                    <select
                      value={scheduleDayOfWeek}
                      onChange={(event) => setScheduleDayOfWeek(event.target.value)}
                      className="h-7 rounded-md border border-input bg-background px-2 text-xs"
                      aria-label="Day of week"
                    >
                      <option value="monday">Monday</option>
                      <option value="tuesday">Tuesday</option>
                      <option value="wednesday">Wednesday</option>
                      <option value="thursday">Thursday</option>
                      <option value="friday">Friday</option>
                      <option value="saturday">Saturday</option>
                      <option value="sunday">Sunday</option>
                    </select>
                  </>
                )}
                {schedulePeriod === "month" && (
                  <>
                    <span className="text-xs text-muted-foreground">on day</span>
                    <Input
                      type="number"
                      min={1}
                      max={31}
                      value={scheduleDayOfMonth}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (value === "") {
                          setScheduleDayOfMonth("");
                          return;
                        }
                        const next = Math.max(1, Math.min(31, Number(value)));
                        setScheduleDayOfMonth(String(next));
                      }}
                      className="h-7 w-[76px] text-xs"
                      aria-label="Day of month"
                    />
                  </>
                )}
                <span className="text-xs text-muted-foreground">at</span>
                <Input
                  type="time"
                  value={scheduleTime}
                  onChange={(event) => setScheduleTime(event.target.value)}
                  className="h-7 w-[110px] text-xs"
                  aria-label="Time of day"
                />
              </>
            )}
              </>
            )}
          </div>
      </section>

      <section className="space-y-5">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">You are...</Label>
          <input
            value={agentPersona}
            onChange={(e) => setAgentPersona(e.target.value)}
            placeholder="a junior researcher specializing in Michigan regulatory policy"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs text-muted-foreground">When triggered, you will...</Label>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-7 px-2 text-xs">
                  Merge tag
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {MERGE_TAG_OPTIONS.map((tag) => (
                  <DropdownMenuItem key={tag} onClick={() => insertMergeTag(tag)}>
                    Insert {tag}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <Textarea
            ref={promptInputRef}
            value={agentTask}
            onChange={(e) => setAgentTask(e.target.value)}
            placeholder="read the updated document, search for related sources, and find additional citations or supporting material"
            className="min-h-[90px] text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Your goal is...</Label>
          <input
            value={agentGoal}
            onChange={(e) => setAgentGoal(e.target.value)}
            placeholder="to surface the most relevant new sources and flag anything that strengthens or contradicts the paper's argument"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Deliver results by...</Label>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="h-7 px-2 text-xs shrink-0">
                  <Plus className="h-3.5 w-3.5 mr-1.5" />
                  Add
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {TOOL_OPTIONS.map((option) => (
                  <DropdownMenuItem key={option.type} onClick={() => handleAddTool(option.type)}>
                    <option.Icon className="h-4 w-4 mr-2" />
                    {option.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            {tools.map((tool, index) => {
              const option = TOOL_OPTIONS.find((item) => item.type === tool);
              if (!option) return null;

              const chipClasses =
                tool === "email"
                  ? "border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                  : tool === "document"
                    ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                    : tool === "resource"
                      ? "border border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                      : "border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100";

              return (
                <button
                  key={`${tool}-${index}`}
                  type="button"
                  onClick={() => setActiveToolModal(tool)}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors ${chipClasses}`}
                >
                  <option.Icon className="h-4 w-4" />
                  <span>{option.label}</span>
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${option.label}`}
                    className="ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleRemoveToolAtIndex(index);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        handleRemoveToolAtIndex(index);
                      }
                    }}
                  >
                    <X className="h-3 w-3" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <Dialog open={!!activeToolModal} onOpenChange={(open) => !open && setActiveToolModal(null)}>
        <DialogContent>
          {activeToolModal === "email" && (
            <>
              <DialogHeader>
                <DialogTitle>Configure Send email</DialogTitle>
                <DialogDescription>Choose who receives the email and what message this automation sends.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email-recipient">Send to</Label>
                  <Input
                    id="email-recipient"
                    placeholder="research-team@mackinac.org"
                    value={emailRecipient}
                    onChange={(event) => setEmailRecipient(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email-subject">Subject</Label>
                  <Input
                    id="email-subject"
                    placeholder="Daily policy update"
                    value={emailSubject}
                    onChange={(event) => setEmailSubject(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email-notes">Email details</Label>
                  <Textarea
                    id="email-notes"
                    placeholder="Include key findings, implications, and recommended next steps."
                    value={emailNotes}
                    onChange={(event) => setEmailNotes(event.target.value)}
                    className="min-h-[120px]"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setActiveToolModal(null)}>
                  Close
                </Button>
                <Button onClick={() => setActiveToolModal(null)}>Save</Button>
              </DialogFooter>
            </>
          )}

          {activeToolModal === "document" && (
            <>
              <DialogHeader>
                <DialogTitle>Configure Create document</DialogTitle>
                <DialogDescription>Set document specifics this automation should generate.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="document-title">Document title</Label>
                  <Input
                    id="document-title"
                    placeholder="Weekly Legislative Watch Brief"
                    value={documentTitle}
                    onChange={(event) => setDocumentTitle(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="document-type">Document type</Label>
                  <Select value={documentType} onValueChange={setDocumentType}>
                    <SelectTrigger id="document-type">
                      <SelectValue placeholder="Select a document type..." />
                    </SelectTrigger>
                    <SelectContent>
                      {agents.map((agent) => (
                        <SelectItem key={agent.id} value={agent.name}>
                          {agent.name}
                        </SelectItem>
                      ))}
                      {agents.length === 0 && (
                        <SelectItem value="__none" disabled>No agents available</SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="document-details">Document specifics</Label>
                  <Textarea
                    id="document-details"
                    placeholder="Describe required sections, tone, and citations."
                    value={documentDetails}
                    onChange={(event) => setDocumentDetails(event.target.value)}
                    className="min-h-[120px]"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setActiveToolModal(null)}>
                  Close
                </Button>
                <Button onClick={() => setActiveToolModal(null)}>Save</Button>
              </DialogFooter>
            </>
          )}

          {activeToolModal === "resource" && (
            <>
              <DialogHeader>
                <DialogTitle>Configure Add resource</DialogTitle>
                <DialogDescription>Set parameters for what resources this automation should include.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="resource-type">Resource type</Label>
                  <Input
                    id="resource-type"
                    placeholder="All resources"
                    value={resourceType}
                    onChange={(event) => setResourceType(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="resource-count">How many resources</Label>
                  <Input
                    id="resource-count"
                    inputMode="numeric"
                    placeholder="10"
                    value={resourceCount}
                    onChange={(event) => setResourceCount(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="resource-notes">Resource parameters</Label>
                  <Textarea
                    id="resource-notes"
                    placeholder="Example: Prefer recent legislative links and include one archived source."
                    value={resourceNotes}
                    onChange={(event) => setResourceNotes(event.target.value)}
                    className="min-h-[120px]"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setActiveToolModal(null)}>
                  Close
                </Button>
                <Button onClick={() => setActiveToolModal(null)}>Save</Button>
              </DialogFooter>
            </>
          )}

          {activeToolModal === "update_document" && (
            <>
              <DialogHeader>
                <DialogTitle>Configure Update document</DialogTitle>
                <DialogDescription>Choose which document to update and what should change.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="update-document-target">Document target</Label>
                  <Input
                    id="update-document-target"
                    list="project-document-target-options"
                    placeholder="Weekly Legislative Watch Brief"
                    value={updateDocumentTarget}
                    onChange={(event) => setUpdateDocumentTarget(event.target.value)}
                  />
                  <datalist id="project-document-target-options">
                    {searchableDocumentOptions.map((docTitle) => (
                      <option key={docTitle} value={docTitle} />
                    ))}
                  </datalist>
                  <p className="text-xs text-muted-foreground">
                    {searchableDocumentOptions.length
                      ? "Type to search and select from current project documents."
                      : "No project documents yet. You can still type a target name manually."}
                  </p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="update-document-instructions">Update instructions</Label>
                  <Textarea
                    id="update-document-instructions"
                    placeholder="Example: Add latest bill movements and refresh the executive summary."
                    value={updateDocumentInstructions}
                    onChange={(event) => setUpdateDocumentInstructions(event.target.value)}
                    className="min-h-[120px]"
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setActiveToolModal(null)}>
                  Close
                </Button>
                <Button onClick={() => setActiveToolModal(null)}>Save</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <div className="sticky bottom-0 z-10 -mx-1 border-t border-border bg-background/95 px-1 pt-4 pb-2 backdrop-blur-sm">
        <div className="flex justify-between">
          {onDelete && initialValues?.id ? (
            <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => setShowDeleteConfirm(true)}>
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          ) : <span />}
          <Button onClick={handleSaveClick}>Save</Button>
        </div>
      </div>

      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete automation?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this automation? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { setShowDeleteConfirm(false); onDelete?.(); }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

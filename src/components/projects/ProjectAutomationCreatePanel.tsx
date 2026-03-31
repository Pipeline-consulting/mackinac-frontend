import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Download, FilePenLine, FilePlus2, FileText, Mail, Plus, X } from "lucide-react";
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
import { useAuth } from "@/contexts/AuthContext";

function getAutomationName(userName?: string) {
  const fallbackName = "Researcher";
  const firstName = userName?.trim().split(/\s+/)[0] || fallbackName;

  if (firstName.endsWith("s")) {
    return `${firstName}' Automation`;
  }

  return `${firstName}'s Automation`;
}

interface ProjectAutomationCreatePanelProps {
  onBack: () => void;
  onSave: (values: AutomationEditorValues) => void;
  initialValues?: AutomationEditorValues;
  availableDocuments?: string[];
}

export type ToolType = "email" | "document" | "resource" | "update_document";

export interface AutomationEditorValues {
  id?: string;
  status?: "in_queue" | "in_process" | "ready_review";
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
  onBack,
  onSave,
  initialValues,
  availableDocuments = [],
}: ProjectAutomationCreatePanelProps) {
  const { user } = useAuth();
  const [scheduleEvery, setScheduleEvery] = useState(initialValues?.scheduleEvery ?? "1");
  const [schedulePeriod, setSchedulePeriod] = useState(initialValues?.schedulePeriod ?? "day");
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(initialValues?.scheduleDayOfWeek ?? "monday");
  const [scheduleDayOfMonth, setScheduleDayOfMonth] = useState(initialValues?.scheduleDayOfMonth ?? "1");
  const [scheduleTime, setScheduleTime] = useState(initialValues?.scheduleTime ?? "09:00");
  const [triggerType, setTriggerType] = useState<"time" | "document_updated">(initialValues?.triggerType ?? "time");
  const [triggerDocumentTarget, setTriggerDocumentTarget] = useState(initialValues?.triggerDocumentTarget ?? "");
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
  };

  const handleRemoveToolAtIndex = (indexToRemove: number) => {
    const toolToRemove = tools[indexToRemove];
    setTools((current) => current.filter((_, index) => index !== indexToRemove));
    if (activeToolModal === toolToRemove) {
      setActiveToolModal(null);
    }
  };

  const handleSaveClick = () => {
    const detectedMergeTags = extractMergeTagsFromPrompt(prompt);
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
      prompt,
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

  const buildExportText = (format: "txt" | "md" | "json") => {
    const detectedMergeTags = extractMergeTagsFromPrompt(prompt);
    const payload = {
      name: automationName.trim() || defaultAutomationName,
      schedule:
        triggerType === "document_updated"
          ? `When document "${triggerDocumentTarget || "Not set"}" is updated`
          : schedulePeriod === "once"
          ? `Once at ${scheduleTime}`
          : schedulePeriod === "week"
          ? `Every ${scheduleEvery} ${schedulePeriod} on ${scheduleDayOfWeek} at ${scheduleTime}`
          : schedulePeriod === "month"
            ? `Every ${scheduleEvery} ${schedulePeriod} on day ${scheduleDayOfMonth} at ${scheduleTime}`
          : schedulePeriod === "day"
            ? `Every ${scheduleEvery} ${schedulePeriod} at ${scheduleTime}`
            : `Every ${scheduleEvery} ${schedulePeriod}`,
      mergeTags: detectedMergeTags,
      prompt,
      tools,
      email: {
        recipient: emailRecipient,
        subject: emailSubject,
        notes: emailNotes,
      },
      document: {
        title: documentTitle,
        type: documentType,
        details: documentDetails,
      },
      resource: {
        type: resourceType,
        count: resourceCount,
        notes: resourceNotes,
      },
      updateDocument: {
        target: updateDocumentTarget,
        instructions: updateDocumentInstructions,
      },
    };

    if (format === "json") {
      return JSON.stringify(payload, null, 2);
    }

    if (format === "md") {
      return `# ${payload.name}

## Schedule
${payload.schedule}

## Merge Tags
${payload.mergeTags.length ? payload.mergeTags.map((tag) => `- ${tag}`).join("\n") : "_None_"}

## Prompt
${payload.prompt || "_No prompt provided._"}

## Tools
${payload.tools
  .map((tool) =>
    `- ${
      tool === "email"
        ? "Send email"
        : tool === "document"
          ? "Create document"
          : tool === "resource"
            ? "Add resource"
            : "Update document"
    }`
  )
  .join("\n")}

## Email
- Recipient: ${payload.email.recipient || "_Not set_"}
- Subject: ${payload.email.subject || "_Not set_"}
- Notes: ${payload.email.notes || "_Not set_"}

## Document
- Title: ${payload.document.title || "_Not set_"}
- Type: ${payload.document.type || "_Not set_"}
- Details: ${payload.document.details || "_Not set_"}

## Resource
- Type: ${payload.resource.type || "_Not set_"}
- Count: ${payload.resource.count || "_Not set_"}
- Notes: ${payload.resource.notes || "_Not set_"}

## Update Document
- Target: ${payload.updateDocument.target || "_Not set_"}
- Instructions: ${payload.updateDocument.instructions || "_Not set_"}
`;
    }

    return `${payload.name}

Schedule: ${payload.schedule}
Prompt: ${payload.prompt || "Not set"}
Merge Tags: ${payload.mergeTags.length ? payload.mergeTags.join(", ") : "None"}
Tools: ${payload.tools
  .map((tool) =>
    tool === "email"
      ? "Send email"
      : tool === "document"
        ? "Create document"
        : tool === "resource"
          ? "Add resource"
          : "Update document"
  )
  .join(", ")}

Email Recipient: ${payload.email.recipient || "Not set"}
Email Subject: ${payload.email.subject || "Not set"}
Email Notes: ${payload.email.notes || "Not set"}

Document Title: ${payload.document.title || "Not set"}
Document Type: ${payload.document.type || "Not set"}
Document Details: ${payload.document.details || "Not set"}

Resource Type: ${payload.resource.type || "Not set"}
Resource Count: ${payload.resource.count || "Not set"}
Resource Notes: ${payload.resource.notes || "Not set"}

Update Document Target: ${payload.updateDocument.target || "Not set"}
Update Document Instructions: ${payload.updateDocument.instructions || "Not set"}
`;
  };

  const handleDownload = (format: "txt" | "md" | "json") => {
    const extension = format;
    const contentType =
      format === "json" ? "application/json" : format === "md" ? "text/markdown" : "text/plain";
    const blob = new Blob([buildExportText(format)], { type: `${contentType};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeName = (automationName.trim() || defaultAutomationName).replace(/[^a-z0-9]+/gi, "-").toLowerCase();
    link.href = url;
    link.download = `${safeName || "automation"}.${extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const insertMergeTag = (tag: string) => {
    const token = `{{${tag}}}`;
    const textarea = promptInputRef.current;
    if (!textarea) {
      setPrompt((current) => (current ? `${current} ${token}` : token));
      return;
    }

    const start = textarea.selectionStart ?? prompt.length;
    const end = textarea.selectionEnd ?? start;
    const next = `${prompt.slice(0, start)}${token}${prompt.slice(end)}`;
    setPrompt(next);

    requestAnimationFrame(() => {
      textarea.focus();
      const caret = start + token.length;
      textarea.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-4 -mt-3 border-b border-border bg-background px-4 md:-mx-6 md:-mt-4 md:px-6">
        <div className="flex h-[52px] items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Button variant="ghost" size="sm" className="h-8 px-2 shrink-0" onClick={onBack} aria-label="Back">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              Back
            </Button>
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
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs shrink-0">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Download
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => handleDownload("txt")}>Download as TXT</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleDownload("md")}>Download as Markdown</DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleDownload("json")}>Download as JSON</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <section className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Trigger</Label>
        <div className="rounded-lg border border-border bg-white p-2">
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
              <>
                <Input
                  list="trigger-document-target-options"
                  placeholder="Select document"
                  value={triggerDocumentTarget}
                  onChange={(event) => setTriggerDocumentTarget(event.target.value)}
                  className="h-7 min-w-[220px] text-xs"
                  aria-label="Trigger document target"
                />
                <datalist id="trigger-document-target-options">
                  {searchableDocumentOptions.map((docTitle) => (
                    <option key={docTitle} value={docTitle} />
                  ))}
                </datalist>
              </>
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
        </div>
      </section>

      <section className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">Tools</Label>
        <div className="rounded-lg border border-border bg-white p-2.5 space-y-2.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="automation-prompt" className="text-xs text-muted-foreground">
                Prompt instructions
              </Label>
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
              id="automation-prompt"
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              placeholder="Describe what this automation should research and output."
              className="min-h-[110px] text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-7 px-2 text-xs shrink-0">
                  <Plus className="h-4 w-4 mr-2" />
                  Add tool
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
                  <Input
                    id="document-type"
                    placeholder="Policy memo"
                    value={documentType}
                    onChange={(event) => setDocumentType(event.target.value)}
                  />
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
        <div className="flex justify-end">
          <Button onClick={handleSaveClick}>Save</Button>
        </div>
      </div>
    </div>
  );
}

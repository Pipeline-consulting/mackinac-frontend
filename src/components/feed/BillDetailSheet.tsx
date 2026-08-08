import { useEffect, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ExternalLink, Globe, Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { useBillDetail } from "@/hooks/useBillDetail";
import {
  useAddBillNote,
  useUpsertMcppPosition,
} from "@/hooks/useMcppPosition";
import { BillTextPanel } from "@/components/feed/BillTextPanel";
import { PositionSelect } from "@/components/feed/PositionSelect";
import { AiSuggestionCard } from "@/components/feed/AiSuggestionCard";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import {
  DIRECTOR_OPTIONS,
  PRIORITY_OPTIONS,
  STATUS_BADGE_COLORS,
  STATUS_LABELS,
  billDocumentLabel,
  impactAreaBadgeClass,
  statusLabel,
  type BillPriority,
  type BillStatusDb,
} from "@/data/bills";

const TIMELINE_STEPS: BillStatusDb[] = [
  "introduced",
  "in_committee",
  "committee_passed",
  "passed_house",
  "passed_senate",
  "enrolled",
  "signed",
];

interface BillDetailSheetProps {
  billId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function BillDetailSheet({
  billId,
  open,
  onOpenChange,
}: BillDetailSheetProps) {
  const { data, isLoading, error } = useBillDetail(billId);
  const upsertPosition = useUpsertMcppPosition();
  const addNote = useAddBillNote();
  const [tab, setTab] = useState("summary");
  const [preferredDocId, setPreferredDocId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    if (!open) return;
    setTab("summary");
    setPreferredDocId(null);
    setNoteDraft("");
  }, [billId, open]);

  const bill = data?.bill;
  const history = data?.history ?? [];
  const documents = data?.documents ?? [];
  const notes = data?.notes ?? [];
  const fullTextUrl = data?.raw.full_text_url ?? null;

  const currentStepIndex = bill?.status
    ? TIMELINE_STEPS.indexOf(bill.status)
    : -1;

  const viewDocumentText = (documentId: string) => {
    setPreferredDocId(documentId);
    setTab("full-text");
  };

  const handleAddNote = () => {
    if (!billId || !noteDraft.trim()) return;
    addNote.mutate(
      { billId, content: noteDraft },
      {
        onSuccess: () => setNoteDraft(""),
      }
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-[720px] p-0 flex flex-col"
      >
        {isLoading && (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {error && (
          <div className="p-6 text-sm text-destructive">
            Failed to load bill details.
          </div>
        )}

        {!isLoading && !error && bill && (
          <>
            <SheetHeader className="px-6 pt-6 pb-4 border-b space-y-3 text-left">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
                      {bill.billNumber}
                    </span>
                    <SheetTitle className="text-lg font-semibold leading-snug">
                      {bill.title}
                    </SheetTitle>
                  </div>
                  {bill.summary && (
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {bill.summary}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {bill.sponsor}
                    {bill.committee && bill.committee !== "—" && (
                      <>
                        {" · "}
                        {bill.chamber} {bill.committee}
                      </>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                        STATUS_BADGE_COLORS[bill.statusLabel] ||
                          "bg-sky-50 text-sky-700 border-sky-200"
                      )}
                    >
                      {bill.statusLabel}
                    </span>
                    <RelevanceBadge
                      billId={bill.id}
                      score={bill.relevanceScore}
                      dataCompleteness={bill.relevanceDataCompleteness}
                      className={
                        bill.relevanceScore != null
                          ? "bg-slate-800 text-white border-slate-800"
                          : undefined
                      }
                    />
                  </div>
                </div>
              </div>

              {/* MCPP controls row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                <ControlField label="MCPP Position">
                  <PositionSelect
                    billId={bill.id}
                    value={bill.position}
                    size="md"
                    className="w-full justify-between"
                  />
                </ControlField>

                <ControlField label="Priority">
                  <Select
                    value={bill.priority ?? undefined}
                    onValueChange={(v) =>
                      upsertPosition.mutate({
                        billId: bill.id,
                        priority: v as BillPriority,
                      })
                    }
                  >
                    <SelectTrigger
                      className={cn(
                        "h-9 text-sm",
                        bill.priority
                          ? "bg-slate-900 text-white border-slate-900"
                          : ""
                      )}
                    >
                      <SelectValue placeholder="Set priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_OPTIONS.map(({ value, label }) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </ControlField>

                <ControlField label="Director">
                  <Select
                    value={bill.director ?? undefined}
                    onValueChange={(v) =>
                      upsertPosition.mutate({
                        billId: bill.id,
                        director: v,
                      })
                    }
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Assign" />
                    </SelectTrigger>
                    <SelectContent>
                      {DIRECTOR_OPTIONS.map((name) => (
                        <SelectItem key={name} value={name}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </ControlField>

                <ControlField label="Visibility">
                  <Select
                    value={bill.isPublished ? "public" : "private"}
                    onValueChange={(v) =>
                      upsertPosition.mutate({
                        billId: bill.id,
                        isPublished: v === "public",
                      })
                    }
                  >
                    <SelectTrigger
                      className={cn(
                        "h-9 text-sm",
                        bill.isPublished
                          ? "bg-slate-900 text-white border-slate-900"
                          : ""
                      )}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">
                        <span className="inline-flex items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5" />
                          Public
                        </span>
                      </SelectItem>
                      <SelectItem value="private">Private</SelectItem>
                    </SelectContent>
                  </Select>
                </ControlField>
              </div>
            </SheetHeader>

            <div className="px-6 pt-4">
              <AiSuggestionCard />
            </div>

            <Tabs
              value={tab}
              onValueChange={setTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <TabsList className="mx-6 mt-4 w-auto justify-start flex-wrap h-auto gap-1">
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="status">Status timeline</TabsTrigger>
                <TabsTrigger value="notes">
                  Notes{notes.length > 0 ? ` (${notes.length})` : ""}
                </TabsTrigger>
                <TabsTrigger value="documents">
                  Documents
                  {documents.length > 0 ? ` (${documents.length})` : ""}
                </TabsTrigger>
                <TabsTrigger value="full-text">Full text</TabsTrigger>
              </TabsList>

              <ScrollArea className="flex-1 px-6 pb-6">
                <TabsContent value="summary" className="mt-4 space-y-4">
                  {bill.summary && (
                    <div>
                      <span className="inline-flex mb-2 rounded-full border bg-muted/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        AI Summary
                      </span>
                      <p className="text-sm leading-relaxed">{bill.summary}</p>
                    </div>
                  )}
                  {bill.summaries.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Legislature analysis
                      </h4>
                      <ul className="space-y-2">
                        {bill.summaries.map((text, i) => (
                          <li
                            key={i}
                            className="text-sm leading-relaxed text-muted-foreground"
                          >
                            {text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {bill.impactAreas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {bill.impactAreas.map((area) => (
                        <span
                          key={area}
                          className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                            impactAreaBadgeClass(area)
                          )}
                        >
                          {area}
                        </span>
                      ))}
                    </div>
                  )}
                  {bill.lastAction && (
                    <div className="rounded-md border bg-muted/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                        Last action
                      </p>
                      <p className="text-sm">{bill.lastAction}</p>
                      {bill.lastActionAt && (
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(
                            new Date(bill.lastActionAt + "T12:00:00"),
                            "MMM d, yyyy"
                          )}
                        </p>
                      )}
                    </div>
                  )}
                  {bill.sourceUrl && (
                    <a
                      href={bill.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-shakespeare-600 hover:underline"
                    >
                      View on legislature.mi.gov
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </TabsContent>

                <TabsContent value="status" className="mt-4 space-y-6">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                      Progress
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {TIMELINE_STEPS.map((step, idx) => {
                        const reached =
                          currentStepIndex >= idx && currentStepIndex !== -1;
                        return (
                          <div
                            key={step}
                            className={cn(
                              "text-[10px] px-2 py-1 rounded border",
                              reached
                                ? "bg-shakespeare-50 border-shakespeare-200 text-shakespeare-800"
                                : "bg-muted/30 text-muted-foreground"
                            )}
                          >
                            {STATUS_LABELS[step]}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                      Action history
                    </h4>
                    <ol className="space-y-3 border-l-2 border-border ml-2 pl-4">
                      {history.map((entry) => (
                        <li key={entry.id} className="relative">
                          <span className="absolute -left-[1.35rem] top-1.5 h-2 w-2 rounded-full bg-shakespeare-500" />
                          <p className="text-sm font-medium leading-snug">
                            {entry.action}
                          </p>
                          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground mt-0.5">
                            {entry.action_date && (
                              <span>
                                {format(
                                  new Date(entry.action_date + "T12:00:00"),
                                  "MMM d, yyyy"
                                )}
                              </span>
                            )}
                            {entry.journal && <span>{entry.journal}</span>}
                            {entry.status && (
                              <span>{statusLabel(entry.status)}</span>
                            )}
                          </div>
                          {entry.journal_url && (
                            <a
                              href={entry.journal_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-shakespeare-600 hover:underline mt-1 inline-flex items-center gap-1"
                            >
                              Journal link
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </li>
                      ))}
                      {history.length === 0 && (
                        <li className="text-sm text-muted-foreground">
                          No history recorded.
                        </li>
                      )}
                    </ol>
                  </div>
                </TabsContent>

                <TabsContent value="notes" className="mt-4 space-y-4">
                  <div className="space-y-2">
                    <Textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Add a note…"
                      className="min-h-[80px] text-sm"
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        disabled={!noteDraft.trim() || addNote.isPending}
                        onClick={handleAddNote}
                      >
                        {addNote.isPending ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                            Saving…
                          </>
                        ) : (
                          "Add note"
                        )}
                      </Button>
                    </div>
                    {addNote.isError && (
                      <p className="text-xs text-destructive">
                        Failed to save note. Ensure the bill_notes migration is
                        applied.
                      </p>
                    )}
                  </div>

                  <ul className="space-y-3">
                    {notes.map((note) => (
                      <li
                        key={note.id}
                        className="rounded-md border bg-muted/20 p-3"
                      >
                        <p className="text-sm whitespace-pre-wrap">
                          {note.content}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-2">
                          {format(new Date(note.created_at), "MMM d, yyyy · h:mm a")}
                        </p>
                      </li>
                    ))}
                    {notes.length === 0 && (
                      <li className="text-sm text-muted-foreground">
                        No notes yet.
                      </li>
                    )}
                  </ul>
                </TabsContent>

                <TabsContent value="documents" className="mt-4">
                  {documents.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No documents available.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {documents.map((doc) => (
                        <li
                          key={doc.id}
                          className="flex items-stretch gap-2 rounded-md border p-3"
                        >
                          <a
                            href={doc.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex flex-1 items-center justify-between gap-2 min-w-0 hover:opacity-80 transition-opacity"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {billDocumentLabel(doc)}
                              </p>
                              {doc.document_type && (
                                <p className="text-xs text-muted-foreground capitalize">
                                  {doc.document_type}
                                </p>
                              )}
                            </div>
                            <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => viewDocumentText(doc.id)}
                            className="shrink-0 text-xs font-medium text-shakespeare-600 hover:underline px-1"
                          >
                            View text
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {bill.sourceUrl && (
                    <a
                      href={bill.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex items-center gap-1 text-sm text-shakespeare-600 hover:underline"
                    >
                      Bill page on legislature.mi.gov
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </TabsContent>

                <TabsContent value="full-text" className="mt-4">
                  <BillTextPanel
                    documents={documents}
                    fullTextUrl={fullTextUrl}
                    preferredDocumentId={preferredDocId}
                  />
                </TabsContent>
              </ScrollArea>
            </Tabs>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ControlField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5 min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      {children}
    </div>
  );
}

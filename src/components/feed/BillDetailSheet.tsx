import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { format } from "date-fns";
import {
  ExternalLink,
  Eye,
  Link2,
  Loader2,
  Maximize2,
  Minimize2,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { expandedBillUrl } from "@/lib/billDetailView";
import { OFFICIAL_CATEGORY_LABEL } from "@/lib/officialCategories";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { BillNotFoundError, useBillDetail } from "@/hooks/useBillDetail";
import { useMclRefDocs } from "@/hooks/useMclRefDocs";
import {
  useBillSummary,
  useIsRegeneratingSummary,
  useRegenerateBillSummary,
} from "@/hooks/useBillSummary";
import { constructSourceUrl } from "@/utils/urlUtils";
import { BillSummaryUnavailableError } from "@/lib/api";
import {
  useAddBillNote,
  useDeleteBillNote,
  useToggleBillNotePin,
  useUpdateBillNote,
  useUpsertMcppPosition,
} from "@/hooks/useMcppPosition";
import { useAuth } from "@/contexts/AuthContext";
import type { DbBillNote } from "@/data/bills";
import { AskJackButton } from "@/components/ask-jack/AskJackButton";
import { AskJackPanel } from "@/components/ask-jack/AskJackPanel";
import { useAskJack, useAskJackPage } from "@/contexts/AskJackContext";
import { BillTextPanel } from "@/components/feed/BillTextPanel";
import { StoredAnalysisText } from "@/components/feed/BillDocumentText";
import { BillAnalysesPanel } from "@/components/feed/BillAnalysesPanel";
import { BillUserTags } from "@/components/feed/BillUserTags";
import { PositionSelect } from "@/components/feed/PositionSelect";
import { TieBarApplyDialog, type TieBarChange } from "@/components/feed/TieBarApplyDialog";
import { TieBarPackageRow } from "@/components/feed/TieBarPackageRow";
import { PriorBillLinks } from "@/components/feed/PriorBillLinks";
import { useTieBarApply } from "@/hooks/useTieBarApply";
import { useTieBarPackages } from "@/hooks/useTieBarPackages";
import { AiGeneratedMeta } from "@/components/feed/AiGeneratedMeta";
import { AiSuggestionCard } from "@/components/feed/AiSuggestionCard";
import { AskExpertModal } from "@/components/feed/AskExpertModal";
import { DepartmentMultiSelect } from "@/components/feed/DepartmentMultiSelect";
import { DepartmentSuggestion } from "@/components/feed/DepartmentSuggestion";
import { ExpertFlagList } from "@/components/feed/ExpertFlagList";
import { ExpertResponseCard } from "@/components/feed/ExpertResponseCard";
import { useExpertRequest } from "@/hooks/useExpertRequest";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import { NonCurrentBadge, NonCurrentBanner } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";
import { SponsorLink } from "@/components/feed/SponsorLink";
import { sponsorFeedHref } from "@/lib/billSponsors";
import {
  PositionDefinitionsHelp,
  PriorityDefinitionsHelp,
} from "@/components/feed/DefinitionsHelp";
import { WATCHING_TOOLTIP } from "@/data/billDefinitions";
import { labelBadgeClass } from "@/data/labelColors";
import {
  DEFAULT_LEGISLATIVE_CYCLE,
  PRIORITY_OPTIONS,
  PRIORITY_UNSET,
  STATUS_BADGE_COLORS,
  STATUS_LABELS,
  billDocumentLabel,
  billVersionLabels,
  isBillAnalysisDocument,
  splitBillDocuments,
  fiscalAnalysisRowLabel,
  formatCycleLabel,
  isUpcomingActionDate,
  mclSectionFromToken,
  sameFieldValue,
  statusLabel,
  trimFeedCardTitle,
  type BillPriority,
  type BillStatusDb,
} from "@/data/bills";
import { useNewUI } from "@/hooks/useNewUI";
import { BillDetailSheet as NewBillDetailSheet } from "@/components/feed/new-ui/BillDetailSheet";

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
  /** Opens another bill in this sheet, e.g. one in the same tie-barred package. */
  onOpenBill?: (billId: string) => void;
  /**
   * The sponsor's name shows that lawmaker's bills in the feed, in this
   * bill's session (PIP-1522). Without it (outside the feed) the name links
   * to the feed instead, the same way.
   */
  onSponsorSelect?: (name: string, cycle: string) => void;
  /** The large centered view instead of the side panel (PIP-1319). */
  expanded?: boolean;
  /** Shows the control that switches views. */
  onExpandedChange?: (expanded: boolean) => void;
}

// Above the sticky tab bar (z-10), so these stay usable while reading down a bill.
const HEADER_ICON_BUTTON = cn(
  "absolute top-4 z-20 inline-flex h-8 w-8 items-center justify-center rounded-sm transition-colors",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
);
const HEADER_ICON_IDLE = "text-muted-foreground opacity-70 hover:bg-secondary hover:opacity-100";
/** A text frame's height in the larger view. */
const EXPANDED_FRAME = "h-[78dvh]";

function CurrentBillDetailSheet({
  billId,
  open,
  onOpenChange,
  onOpenBill,
  onSponsorSelect,
  expanded = false,
  onExpandedChange,
}: BillDetailSheetProps) {
  const { data, isLoading, error } = useBillDetail(billId);
  const generatedSummary = useBillSummary(billId ?? undefined, open && !!billId);
  const regenerateSummary = useRegenerateBillSummary();
  const regeneratingThisBill = useIsRegeneratingSummary(billId ?? undefined);
  const upsertPosition = useUpsertMcppPosition();
  const addNote = useAddBillNote();
  const toggleNotePin = useToggleBillNotePin();
  const updateNote = useUpdateBillNote();
  const deleteNote = useDeleteBillNote();
  const { user } = useAuth();
  const [tab, setTab] = useState("summary");
  const [preferredDocId, setPreferredDocId] = useState<string | null>(null);
  const [openAnalysisDocId, setOpenAnalysisDocId] = useState<string | null>(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(
    null
  );
  const [noteDraft, setNoteDraft] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [noteToDelete, setNoteToDelete] = useState<DbBillNote | null>(null);
  // A double click lands before the disabled button re-renders; refs update
  // synchronously, so the second click is ignored.
  const addingNoteRef = useRef(false);
  const savingNoteRef = useRef(false);
  const [askExpertOpen, setAskExpertOpen] = useState(false);
  const expertRequest = useExpertRequest(billId);

  useEffect(() => {
    if (!open) return;
    setTab("summary");
    setPreferredDocId(null);
    setOpenAnalysisDocId(null);
    setSelectedAnalysisId(null);
    setNoteDraft("");
    setEditingNoteId(null);
    setEditDraft("");
    setNoteToDelete(null);
    setAskExpertOpen(false);
  }, [billId, open]);

  const bill = data?.bill;
  const { isOpen: askJackOpen } = useAskJack();
  const [shownVersionId, setShownVersionId] = useState<string | null>(null);
  useAskJackPage(
    "bill",
    open && billId && !error
      ? {
          label: bill?.id === billId ? bill.billNumber : "this bill",
          item: {
            kind: "bill",
            id: billId,
            document_id: tab === "full-text" ? shownVersionId : null,
            active_tab: tab,
          },
        }
      : null
  );
  // A bill from a session that has ended is marked in the header and under it (PIP-1641).
  const pastSession = nonCurrentBill(bill?.legislativeCycle);
  // The sponsor's name, in the header and the Summary tab (PIP-1522), with
  // party, district and hometown after it when matched (PIP-1564).
  const sponsorLink = bill ? (
    <SponsorLink
      name={bill.sponsorName ?? bill.sponsor}
      onSelect={onSponsorSelect && ((name) => onSponsorSelect(name, bill.legislativeCycle))}
      to={
        !onSponsorSelect && bill.sponsorName
          ? sponsorFeedHref(bill.sponsorName, bill.legislativeCycle, DEFAULT_LEGISLATIVE_CYCLE)
          : undefined
      }
      // Leaving the page for the feed closes the panel first, so its open
      // state never outlives the page (Back returns to it closed).
      onNavigate={() => onOpenChange(false)}
      roster={bill}
    />
  ) : null;
  const tieBarPackages = useTieBarPackages(bill ? [bill.legislativeCycle] : []);
  const tieBarPackage = bill ? tieBarPackages.packageFor(bill.id) : undefined;
  const tieBar = useTieBarApply({
    billId: bill?.id ?? "",
    title: bill?.title ?? "",
    pkg: tieBarPackage,
    packagesPending: tieBarPackages.pending,
  });
  // Position, priority and departments share the apply-to-package choice. As on
  // the feed card, re-picking the current position still offers the package but
  // does not resave this bill on its own. The priority and department controls
  // only report a different value, so they cannot be re-picked.
  const changeOrOfferPackage = (change: TieBarChange) => {
    if (!bill) return;
    tieBar.request(change, () => {
      if (sameFieldValue(change.value, bill[change.field])) return;
      upsertPosition.mutate({ billId: bill.id, [change.field]: change.value });
    });
  };
  const mclRefDocs = useMclRefDocs(
    (bill?.mclRefs ?? []).map(mclSectionFromToken)
  );
  // Header shows the subject; the section list and tie-bar stay under "Full official title".
  const shortTitle = trimFeedCardTitle(bill?.title ?? "");
  const titleIsTrimmed = shortTitle !== (bill?.title ?? "").trim();
  const history = data?.history ?? [];
  const upcomingHistory = history
    .filter((entry) => isUpcomingActionDate(entry.action_date))
    .sort((a, b) => {
      const byDate = (a.action_date ?? "").localeCompare(b.action_date ?? "");
      if (byDate !== 0) return byDate;
      return (a.sequence ?? 0) - (b.sequence ?? 0);
    });
  const skippedCommittee = history.some((entry) => entry.skipped_committee);
  const documents = data?.documents ?? [];
  const analyses = data?.analyses ?? [];
  const notes = data?.notes ?? [];
  const noteAuthors = data?.noteAuthors ?? {};

  // The note being edited can vanish (deleted in another tab); release the
  // single-editor lock so the other notes' Edit buttons work again.
  useEffect(() => {
    if (editingNoteId && !notes.some((note) => note.id === editingNoteId)) {
      setEditingNoteId(null);
      setEditDraft("");
    }
  }, [editingNoteId, notes]);
  const fullTextUrl = data?.raw.full_text_url ?? null;
  const positionSetterLabel = data?.positionSetterLabel;

  const currentStepIndex = bill?.status
    ? TIMELINE_STEPS.indexOf(bill.status)
    : -1;

  const viewDocumentText = (documentId: string) => {
    setPreferredDocId(documentId);
    setTab("full-text");
  };

  const viewAnalysisText = (analysisId: string) => {
    setSelectedAnalysisId(analysisId);
    setTab("analyses");
  };

  // Versions of the bill text, then the analyses stored next to it, best first
  // the way the Full text chips are. Versions open in Full text; a stored
  // analysis opens in place here, since Full text only shows bill text (FB-15).
  const { textDocuments, analysisDocuments, documentRows } = useMemo(() => {
    const { versions, storedAnalyses } = splitBillDocuments(documents, analyses, fullTextUrl);
    const labels = new Map([
      ...billVersionLabels(versions),
      ...billVersionLabels(storedAnalyses),
    ]);
    return {
      textDocuments: versions,
      analysisDocuments: storedAnalyses,
      documentRows: [...versions, ...storedAnalyses].map((doc) => ({
        doc,
        label: labels.get(doc.id) ?? billDocumentLabel(doc),
        isAnalysis: isBillAnalysisDocument(doc),
      })),
    };
  }, [documents, analyses, fullTextUrl]);
  const documentTabCount = documentRows.length + analyses.length;

  const handleAddNote = () => {
    if (!billId || !noteDraft.trim() || addingNoteRef.current) return;
    addingNoteRef.current = true;
    addNote.mutate(
      { billId, content: noteDraft },
      {
        onSuccess: () => setNoteDraft(""),
        onSettled: () => {
          addingNoteRef.current = false;
        },
      }
    );
  };

  const startEditingNote = (note: DbBillNote) => {
    setEditingNoteId(note.id);
    setEditDraft(note.content);
  };

  const handleSaveNoteEdit = (note: DbBillNote) => {
    const content = editDraft.trim();
    if (!billId || !content || savingNoteRef.current) return;
    if (content === note.content.trim()) {
      setEditingNoteId(null);
      return;
    }
    savingNoteRef.current = true;
    updateNote.mutate(
      { billId, noteId: note.id, content },
      {
        onSuccess: () =>
          setEditingNoteId((current) => (current === note.id ? null : current)),
        onSettled: () => {
          savingNoteRef.current = false;
        },
      }
    );
  };

  const confirmDeleteNote = () => {
    if (!billId || !noteToDelete) return;
    deleteNote.mutate(
      { billId, noteId: noteToDelete.id },
      { onSettled: () => setNoteToDelete(null) }
    );
  };

  // The URL drops the larger view as the bill closes; the view keeps its place
  // until the closing animation ends.
  const openLayoutExpanded = useRef(expanded);
  if (open) openLayoutExpanded.current = expanded;
  const showExpanded = openLayoutExpanded.current;

  const copyBillLink = () => {
    if (!billId) return;
    // Started synchronously: Safari only allows a clipboard write inside the click.
    // No clipboard outside HTTPS, where the call itself would throw.
    const copying =
      navigator.clipboard?.writeText(expandedBillUrl(window.location.origin, billId)) ??
      Promise.reject(new Error("Clipboard unavailable"));
    copying
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Unable to copy the link."));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={showExpanded ? "center" : "right"}
        className={cn(
          "p-0 gap-0 flex overflow-hidden",
          showExpanded
            ? // Below 768px the panel already fills the screen, so this must not be smaller.
              "h-[100dvh] w-full md:h-[94dvh] md:w-[min(1000px,96vw)] max-md:rounded-none max-md:border-0"
            : "h-full w-full sm:max-w-[720px]",
          // Ask JACK sits beside the bill, so the bill keeps its width.
          askJackOpen && (showExpanded ? "lg:w-[min(1400px,96vw)]" : "lg:max-w-[1120px]")
        )}
      >
        {/* `relative`: the header icons belong to the bill, not to the chat beside it. */}
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        {isLoading && (
          <div className="flex flex-1 items-center justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        )}

        {error instanceof BillNotFoundError ? (
          <div className="p-6 text-sm text-muted-foreground">
            <SheetTitle className="text-base">Bill not found</SheetTitle>
            <p className="mt-2">This bill may have been removed, or the link may be wrong.</p>
          </div>
        ) : error ? (
          <div className="p-6 text-sm text-destructive">
            Failed to load bill details.
          </div>
        ) : null}

        {!isLoading && !error && bill && (
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            {/* A native title, not a Radix tooltip: the sheet autofocuses this
                button on open, and a focus-opened tooltip would pop up every time. */}
            <button
              type="button"
              title={`${bill.isWatched ? "Unwatch bill" : "Watch bill"}\n${WATCHING_TOOLTIP}`}
              aria-pressed={bill.isWatched}
              aria-label={bill.isWatched ? "Unwatch bill" : "Watch bill"}
              disabled={upsertPosition.isPending}
              onClick={() =>
                upsertPosition.mutate({
                  billId: bill.id,
                  isWatched: !bill.isWatched,
                })
              }
              className={cn(
                HEADER_ICON_BUTTON,
                "right-12 disabled:opacity-60",
                bill.isWatched ? "bg-sky-50 text-sky-700 hover:bg-sky-100" : HEADER_ICON_IDLE
              )}
            >
              <Eye className="h-4 w-4" />
            </button>

            {/* Native titles too, for the same reason as the Watch button. */}
            {onExpandedChange && (
              <button
                type="button"
                title={showExpanded ? "Back to side panel" : "Open larger view"}
                aria-label={showExpanded ? "Back to side panel" : "Open larger view"}
                onClick={() => onExpandedChange(!showExpanded)}
                // Below 768px both views fill the screen, so there is nothing to switch.
                className={cn(HEADER_ICON_BUTTON, HEADER_ICON_IDLE, "right-20 hidden md:inline-flex")}
              >
                {showExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
            {showExpanded && (
              <button
                type="button"
                title="Copy link to this view"
                aria-label="Copy link to this view"
                onClick={copyBillLink}
                className={cn(HEADER_ICON_BUTTON, HEADER_ICON_IDLE, "right-20 md:right-28")}
              >
                <Link2 className="h-4 w-4" />
              </button>
            )}

            <SheetHeader className="shrink-0 px-6 pt-6 pb-4 pr-20 border-b space-y-3 text-left">
              {/* Only the title row sits beside the header icons. */}
              <div
                className={cn(
                  "flex items-start justify-between gap-3",
                  showExpanded ? "pr-16" : onExpandedChange && "pr-8"
                )}
              >
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold text-shakespeare-600">
                      {bill.billNumber}
                    </span>
                    <Badge variant="outline">{bill.chamber}</Badge>
                    {pastSession ? (
                      <NonCurrentBadge marker={pastSession} />
                    ) : (
                      <Badge variant="secondary" className="font-normal">
                        {formatCycleLabel(bill.legislativeCycle)}
                      </Badge>
                    )}
                    <SheetTitle className="text-lg font-semibold leading-snug">
                      {shortTitle}
                    </SheetTitle>
                  </div>
                  {titleIsTrimmed && (
                    <details className="group text-xs text-muted-foreground">
                      <summary className="cursor-pointer select-none hover:text-foreground">
                        <span className="group-open:hidden">Show full official title</span>
                        <span className="hidden group-open:inline">Hide full official title</span>
                      </summary>
                      <p className="mt-1 leading-relaxed break-words">{bill.title}</p>
                    </details>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {sponsorLink}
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
                          "bg-slate-100 text-slate-600"
                      )}
                    >
                      {bill.statusLabel}
                    </span>
                    <RelevanceBadge
                      billId={bill.id}
                      score={bill.relevanceScore}
                      dataCompleteness={bill.relevanceDataCompleteness}
                      isExcluded={bill.relevanceExcluded}
                      exclusionTopics={bill.relevanceExclusionTopics}
                      algoVersion={bill.relevanceAlgoVersion}
                    />
                    <AskJackButton />
                  </div>
                  {bill.relevanceExcluded && (
                    <p className="text-xs text-muted-foreground">
                      Out of scope
                      {bill.relevanceExclusionTopics.length
                        ? ` — every assigned topic is on Mackinac's always-exclude list: ${bill.relevanceExclusionTopics.join(", ")}.`
                        : " — every assigned topic is on Mackinac's always-exclude list."}
                    </p>
                  )}
                </div>
              </div>

              {/* MCPP controls row */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                <ControlField
                  label="MCPP Position"
                  help={<PositionDefinitionsHelp />}
                >
                  <PositionSelect
                    billId={bill.id}
                    value={bill.position}
                    size="md"
                    className="w-full justify-between"
                    onPick={(position) =>
                      changeOrOfferPackage({ field: "position", value: position })
                    }
                  />
                </ControlField>

                <ControlField
                  label="Priority"
                  help={<PriorityDefinitionsHelp />}
                >
                  {/* Always controlled ("" shows the placeholder): a pick cancelled
                      in the package dialog must snap back to the saved value. */}
                  <Select
                    value={bill.priority ?? ""}
                    onValueChange={(v) =>
                      changeOrOfferPackage({
                        field: "priority",
                        value: v === PRIORITY_UNSET ? null : (v as BillPriority),
                      })
                    }
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Select priority" />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_OPTIONS.map(({ value, label }) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                      {bill.priority && (
                        <SelectItem value={PRIORITY_UNSET}>
                          <span className="text-muted-foreground">
                            Clear priority
                          </span>
                        </SelectItem>
                      )}
                    </SelectContent>
                  </Select>
                </ControlField>

                <ControlField label="Department">
                  <DepartmentMultiSelect
                    value={bill.departments}
                    placeholder="Assign"
                    disabled={upsertPosition.isPending}
                    commitOnUnmount
                    // The bill panel is a modal sheet.
                    modal
                    onChange={(departments) =>
                      changeOrOfferPackage({ field: "departments", value: departments })
                    }
                  />
                </ControlField>
              </div>

              <DepartmentSuggestion
                billId={bill.id}
                hasDepartment={bill.departments.length > 0}
                saving={upsertPosition.isPending}
                onSave={(departments) =>
                  changeOrOfferPackage({ field: "departments", value: departments })
                }
              />

              <BillUserTags billId={bill.id} />

              {bill.position && bill.positionSetAt && (
                <p className="text-[11px] text-muted-foreground">
                  Position set
                  {positionSetterLabel || bill.positionSetBy
                    ? ` by ${positionSetterLabel || "staff"}`
                    : ""}
                  {" · "}
                  {format(new Date(bill.positionSetAt), "MMM d, yyyy · h:mm a")}
                </p>
              )}

              {tieBarPackage && (
                <TieBarPackageRow billId={bill.id} pkg={tieBarPackage} onOpenBill={onOpenBill} />
              )}
              {(tieBar.offersPackage || tieBar.dialog.open) && (
                <TieBarApplyDialog billId={bill.id} billNumber={bill.billNumber} {...tieBar.dialog} />
              )}
            </SheetHeader>

            {pastSession && <NonCurrentBanner marker={pastSession} className="mx-6 mb-0 mt-4 shrink-0" />}

            <div className="shrink-0 px-6 pt-4">
              <div
                className={cn(
                  "overflow-hidden rounded-xl border",
                  expertRequest.data ? "border-slate-200" : "border-sky-200"
                )}
              >
                {expertRequest.data ? (
                  <div className="grid sm:grid-cols-2">
                    <AiSuggestionCard
                      billId={bill.id}
                      billLabel={bill.billNumber}
                      className="rounded-none border-0 border-b sm:border-b-0 sm:border-r border-sky-200"
                    />
                    <ExpertResponseCard
                      billId={bill.id}
                      request={expertRequest.data}
                    />
                  </div>
                ) : (
                  <AiSuggestionCard
                    billId={bill.id}
                    billLabel={bill.billNumber}
                    className="rounded-none border-0 border-b-0"
                  />
                )}
                {/* Stays after an expert is assigned: the dialog then offers only
                    the flag, so more experts can be made aware (PIP-1397). */}
                <div className="flex items-center gap-3.5 border-t border-sky-200 bg-slate-50 px-[18px] py-3.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Assign an expert
                    </div>
                    <p className="text-[13.5px] text-slate-600">
                      {expertRequest.data
                        ? "One expert is assigned. You can still flag others to make them aware."
                        : "Not settled? Send this bill to one expert for a position, or just make them aware."}
                    </p>
                  </div>
                  <Button
                    type="button"
                    className="h-9 shrink-0 bg-slate-900 px-3.5 text-[13.5px] font-semibold text-white hover:bg-slate-800"
                    onClick={() => setAskExpertOpen(true)}
                  >
                    Assign an expert
                  </Button>
                </div>
              </div>
              <ExpertFlagList billId={bill.id} />
              <AskExpertModal
                open={askExpertOpen}
                onOpenChange={setAskExpertOpen}
                billId={bill.id}
                billNumber={bill.billNumber}
                assignedExpertId={bill.expertId}
              />
            </div>

            <Tabs
              value={tab}
              onValueChange={setTab}
              className="flex flex-col"
            >
              <TabsList
                className={cn(
                  "sticky top-0 z-10 mx-6 mt-4 w-auto justify-start flex-wrap h-auto gap-1 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 border-b rounded-none pb-2",
                  // Clear of the header icons they scroll under. In the panel, tighter
                  // tabs keep all six on one row beside the icons.
                  showExpanded ? "pr-28" : onExpandedChange && "pr-20 [&>button]:px-2"
                )}
              >
                <TabsTrigger value="summary">Summary</TabsTrigger>
                <TabsTrigger value="status">Status timeline</TabsTrigger>
                <TabsTrigger value="notes">
                  Notes{notes.length > 0 ? ` (${notes.length})` : ""}
                </TabsTrigger>
                <TabsTrigger value="documents">
                  Documents
                  {documentTabCount > 0 ? ` (${documentTabCount})` : ""}
                </TabsTrigger>
                <TabsTrigger value="analyses">
                  Analyses
                  {analyses.length > 0 ? ` (${analyses.length})` : ""}
                </TabsTrigger>
                <TabsTrigger value="full-text">Full text</TabsTrigger>
              </TabsList>

              <div className="px-6 pb-8">
                <TabsContent value="summary" className="mt-4 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-md border bg-muted/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                        Sponsor
                      </p>
                      <p className="text-sm">
                        {sponsorLink}
                      </p>
                    </div>
                    <div className="rounded-md border bg-muted/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1">
                        Introduced
                      </p>
                      <p className="text-sm">
                        {bill.introducedDate
                          ? format(
                              new Date(bill.introducedDate + "T12:00:00"),
                              "MMM d, yyyy"
                            )
                          : "—"}
                      </p>
                    </div>
                  </div>
                  {generatedSummary.isLoading ? (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating summary…
                    </div>
                  ) : generatedSummary.error instanceof
                    BillSummaryUnavailableError ? (
                    <p className="text-sm text-muted-foreground">
                      Full bill text is not available, so a summary could not be
                      generated.
                    </p>
                  ) : generatedSummary.error ? (
                    <p className="text-sm text-destructive">
                      {generatedSummary.error.message ||
                        "Failed to generate summary."}
                    </p>
                  ) : generatedSummary.data ? (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        Summary
                      </h4>
                      <p className="text-sm leading-relaxed">
                        {generatedSummary.data.summary}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setTab("full-text")}
                          className="inline-flex items-center gap-1 text-xs text-shakespeare-600 hover:underline"
                        >
                          Read full text
                        </button>
                        {billId && (
                          <AiGeneratedMeta
                            date={generatedSummary.data.created_at}
                            regenerating={regeneratingThisBill}
                            onRegenerate={() => regenerateSummary.mutate({ billId, billLabel: bill.billNumber })}
                          />
                        )}
                      </div>
                    </div>
                  ) : null}
                  {bill.mclRefs.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
                        MCL references
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {bill.mclRefs.map((token) => {
                          const section = mclSectionFromToken(token);
                          const docId = mclRefDocs.data?.get(section);
                          const href = docId
                            ? `/regulation/${docId}`
                            : constructSourceUrl(
                                "Michigan Compiled Laws",
                                section,
                                undefined
                              );
                          if (!href) return null;
                          return (
                            <a
                              key={token}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-medium text-shakespeare-700 border-shakespeare-200 bg-shakespeare-50 hover:underline"
                            >
                              {token}
                              {!docId && <ExternalLink className="h-3 w-3" />}
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {/* Keyed so an offered Undo belongs to this bill only. */}
                  <PriorBillLinks
                    key={bill.id}
                    billId={bill.id}
                    billLabel={bill.billNumber}
                    cycle={bill.legislativeCycle}
                    onOpenBill={onOpenBill}
                  />
                  {bill.impactAreas.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {bill.impactAreas.map((area) => (
                        <span
                          key={area}
                          className={cn(
                            "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                            labelBadgeClass(area)
                          )}
                          title={`${OFFICIAL_CATEGORY_LABEL}: ${area}`}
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
                  {upcomingHistory.length > 0 && (
                    <div className="rounded-md border bg-muted/30 p-3">
                      <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-2">
                        Upcoming
                      </p>
                      <ul className="space-y-2">
                        {upcomingHistory.map((entry) => (
                          <li key={entry.id}>
                            <p className="text-sm">{entry.action}</p>
                            {entry.action_date && (
                              <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 font-medium"
                                >
                                  Upcoming
                                </Badge>
                                {format(
                                  new Date(entry.action_date + "T12:00:00"),
                                  "MMM d, yyyy"
                                )}
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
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
                  {skippedCommittee && (
                    <div
                      role="status"
                      className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-3"
                    >
                      <Badge variant="destructive">Skipped Committee</Badge>
                      <p className="mt-2 text-sm">
                        This bill reached the floor without a standing-committee
                        report.
                      </p>
                    </div>
                  )}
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
                        <li
                          key={entry.id}
                          className={cn(
                            "relative",
                            entry.skipped_committee &&
                              "rounded-r-md bg-destructive/5 pr-2"
                          )}
                        >
                          <span
                            className={cn(
                              "absolute -left-[1.35rem] top-1.5 h-2 w-2 rounded-full",
                              entry.skipped_committee
                                ? "bg-destructive"
                                : "bg-shakespeare-500"
                            )}
                          />
                          <p className="text-sm font-medium leading-snug">
                            {entry.action}
                          </p>
                          {entry.skipped_committee && (
                            <p className="text-xs font-medium text-destructive mt-0.5">
                              Skipped committee
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground mt-0.5">
                            {isUpcomingActionDate(entry.action_date) && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 font-medium"
                              >
                                Upcoming
                              </Badge>
                            )}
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
                        Couldn&apos;t save the note. Your text is still here, so
                        you can try again.
                      </p>
                    )}
                  </div>

                  <ul className="space-y-3">
                    {notes.map((note) => (
                      <li
                        key={note.id}
                        className={cn(
                          "rounded-md border bg-muted/20 p-3",
                          note.is_pinned && "border-shakespeare-200 bg-shakespeare-50/40"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2">
                          {editingNoteId === note.id ? (
                            <div className="flex-1 space-y-2">
                              <Textarea
                                value={editDraft}
                                onChange={(e) => setEditDraft(e.target.value)}
                                aria-label="Edit note"
                                className="min-h-[80px] text-sm"
                                autoFocus
                              />
                              <div className="flex justify-end gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={updateNote.isPending}
                                  onClick={() => setEditingNoteId(null)}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={!editDraft.trim() || updateNote.isPending}
                                  onClick={() => handleSaveNoteEdit(note)}
                                >
                                  {updateNote.isPending ? (
                                    <>
                                      <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                                      Saving…
                                    </>
                                  ) : (
                                    "Save"
                                  )}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <p className="text-sm whitespace-pre-wrap flex-1 min-w-0 [overflow-wrap:anywhere]">
                              {note.content}
                            </p>
                          )}
                          {note.author_id === user?.id && editingNoteId !== note.id && (
                            <>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0"
                                title="Edit note"
                                aria-label="Edit note"
                                // One editor at a time, so an open draft is never dropped.
                                disabled={editingNoteId !== null}
                                onClick={() => startEditingNote(note)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0"
                                title="Delete note"
                                aria-label="Delete note"
                                onClick={() => setNoteToDelete(note)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 shrink-0"
                            title={note.is_pinned ? "Unpin note" : "Pin note"}
                            disabled={
                              toggleNotePin.isPending &&
                              toggleNotePin.variables?.noteId === note.id
                            }
                            onClick={() => {
                              if (!billId) return;
                              toggleNotePin.mutate({
                                billId,
                                noteId: note.id,
                                isPinned: !note.is_pinned,
                              });
                            }}
                          >
                            {note.is_pinned ? (
                              <PinOff className="h-3.5 w-3.5" />
                            ) : (
                              <Pin className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-2">
                          {note.is_pinned ? "Pinned · " : ""}
                          <span className="font-medium text-foreground/80">
                            {noteAuthors[note.author_id] ??
                              (note.author_id === user?.id
                                ? user.name?.trim() || user.email
                                : undefined) ??
                              "Unknown user"}
                          </span>
                          {" · "}
                          {format(new Date(note.created_at), "MMM d, yyyy · h:mm a")}
                          {note.edited_at && (
                            <>
                              {" · edited "}
                              {format(new Date(note.edited_at), "MMM d, yyyy · h:mm a")}
                            </>
                          )}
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
                  {documentTabCount === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No documents available.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {documentRows.map(({ doc, label, isAnalysis }) => (
                        <li key={doc.id} className="rounded-md border p-3">
                          <div className="flex items-stretch gap-2">
                            <a
                              href={doc.file_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex flex-1 items-center justify-between gap-2 min-w-0 hover:opacity-80 transition-opacity"
                            >
                              <p className="text-sm font-medium truncate min-w-0">{label}</p>
                              <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                            </a>
                            <button
                              type="button"
                              aria-expanded={isAnalysis ? openAnalysisDocId === doc.id : undefined}
                              onClick={() =>
                                isAnalysis
                                  ? setOpenAnalysisDocId((current) => (current === doc.id ? null : doc.id))
                                  : viewDocumentText(doc.id)
                              }
                              className="shrink-0 text-xs font-medium text-shakespeare-600 hover:underline px-1"
                            >
                              {isAnalysis && openAnalysisDocId === doc.id ? "Hide text" : "View text"}
                            </button>
                          </div>
                          {isAnalysis && openAnalysisDocId === doc.id && (
                            <div className="mt-3">
                              <StoredAnalysisText
                                documentId={doc.id}
                                label={label}
                                frameClassName={showExpanded ? EXPANDED_FRAME : undefined}
                              />
                            </div>
                          )}
                        </li>
                      ))}
                      {analyses.map((item) => (
                        <li
                          key={`analysis-${item.id}`}
                          className="flex items-stretch gap-2 rounded-md border p-3"
                        >
                          <a
                            href={item.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex flex-1 items-center justify-between gap-2 min-w-0 hover:opacity-80 transition-opacity"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {fiscalAnalysisRowLabel(item)}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <Badge className="bg-sky-100 text-sky-700 hover:bg-sky-100">
                                  Fiscal analysis
                                </Badge>
                                <p className="text-xs text-muted-foreground">
                                  {item.analysis_date
                                    ? format(
                                        new Date(
                                          item.analysis_date + "T12:00:00"
                                        ),
                                        "MMM d, yyyy"
                                      )
                                    : "Date not listed"}
                                  {item.page_count
                                    ? ` · ${item.page_count} pages`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <ExternalLink className="h-4 w-4 text-muted-foreground shrink-0" />
                          </a>
                          <button
                            type="button"
                            onClick={() => viewAnalysisText(item.id)}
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

                <TabsContent value="analyses" className="mt-4">
                  <BillAnalysesPanel
                    analyses={analyses}
                    selectedId={selectedAnalysisId}
                    onSelectedIdChange={setSelectedAnalysisId}
                  />
                </TabsContent>

                <TabsContent value="full-text" className="mt-4">
                  <BillTextPanel
                    frameClassName={showExpanded ? EXPANDED_FRAME : undefined}
                    documents={textDocuments}
                    fullTextUrl={fullTextUrl}
                    preferredDocumentId={preferredDocId}
                    isCurrentSession={bill.legislativeCycle === DEFAULT_LEGISLATIVE_CYCLE}
                    hasAnalyses={analysisDocuments.length + analyses.length > 0}
                    onShowDocuments={() => setTab("documents")}
                    onVersionShown={setShownVersionId}
                  />
                </TabsContent>
              </div>
            </Tabs>
          </div>
        )}
        </div>
        {/* Inside the sheet: it is modal, so nothing beside it could be clicked.
            On a small screen the chat covers the bill, the sheet's X included. */}
        {askJackOpen && (
          <AskJackPanel className="absolute inset-0 z-30 lg:static lg:z-auto lg:w-[400px] lg:shrink-0 lg:border-l" />
        )}
      </SheetContent>

      <AlertDialog
        open={noteToDelete !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen && !deleteNote.isPending) setNoteToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this note?</AlertDialogTitle>
            <AlertDialogDescription>
              The note is removed for everyone on the team. This can&apos;t be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteNote.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteNote.isPending}
              onClick={(e) => {
                e.preventDefault();
                confirmDeleteNote();
              }}
            >
              {deleteNote.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

function ControlField({
  label,
  help,
  children,
}: {
  label: string;
  /** Definitions helper shown after the label. */
  help?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-center gap-1">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {help}
      </div>
      {children}
    </div>
  );
}

/** Shows the redesign (PIP-1561) while the New UI switch is on. */
export function BillDetailSheet(props: BillDetailSheetProps) {
  const { enabled } = useNewUI();
  return enabled ? <NewBillDetailSheet {...props} /> : <CurrentBillDetailSheet {...props} />;
}

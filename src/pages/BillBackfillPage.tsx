import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Circle, FileText, Loader2 } from "lucide-react";

import {
  BackfillRow,
  type BackfillNoteStatus,
} from "@/components/feed/BackfillRow";
import { BillDetailSheet } from "@/components/feed/BillDetailSheet";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  DEFAULT_LEGISLATIVE_CYCLE,
  POSITION_OPTIONS,
  formatCycleLabel,
  type DbBillNote,
  type McppPositionValue,
} from "@/data/bills";
import {
  useBillFeedStats,
  useBills,
  useLegislativeCycles,
} from "@/hooks/useBills";
import {
  useAddBillNote,
  useUpdateBillNote,
  useUpsertMcppPosition,
} from "@/hooks/useMcppPosition";

const BACKFILL_PAGE_SIZE = 100;
const NOTE_AUTOSAVE_DELAY_MS = 2000;

interface NoteEntry {
  draft: string;
  savedContent: string;
  noteId: string | null;
  status: BackfillNoteStatus;
}

const EMPTY_ENTRY: NoteEntry = {
  draft: "",
  savedContent: "",
  noteId: null,
  status: "idle",
};

export default function BillBackfillPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const cycle = searchParams.get("cycle") || DEFAULT_LEGISLATIVE_CYCLE;
  const showAll = searchParams.get("show") === "all";

  const [activeBillId, setActiveBillId] = useState<string | null>(null);
  const [detailBillId, setDetailBillId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [sessionPositioned, setSessionPositioned] = useState<Set<string>>(
    () => new Set()
  );
  // Ref is the source of truth for note drafts (flush needs sync reads);
  // state mirrors it for rendering.
  const entriesRef = useRef<Record<string, NoteEntry>>({});
  const [noteEntries, setNoteEntries] = useState<Record<string, NoteEntry>>({});
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef<Set<string>>(new Set());
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastActiveIndexRef = useRef(0);
  // Bills we've already checked for an existing note this page-load, so we
  // don't re-query on every position save or "Load more" page.
  const seededRef = useRef<Set<string>>(new Set());

  const filters = useMemo(
    () => ({
      cycle,
      position: (showAll ? "all" : "unset") as "all" | "unset",
      sort: "relevance_desc" as const,
      pageSize: BACKFILL_PAGE_SIZE,
    }),
    [cycle, showAll]
  );

  const {
    data,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
  } = useBills(filters);
  const { data: stats } = useBillFeedStats(cycle);
  const { data: legislativeCycles = [] } = useLegislativeCycles();

  const bills = useMemo(() => data?.bills ?? [], [data?.bills]);
  const totalCount = data?.totalCount ?? 0;

  const upsertPosition = useUpsertMcppPosition();
  const addNote = useAddBillNote();
  const updateNote = useUpdateBillNote();

  const updateEntry = useCallback(
    (billId: string, patch: Partial<NoteEntry>) => {
      const current = entriesRef.current[billId] ?? EMPTY_ENTRY;
      entriesRef.current = {
        ...entriesRef.current,
        [billId]: { ...current, ...patch },
      };
      setNoteEntries(entriesRef.current);
    },
    []
  );

  // Prefill drafts with each bill's latest existing note (by this user) so
  // a saved note survives a refresh instead of getting a duplicate insert
  // on the next save. Only bills never seeded before are queried, and a
  // fetch never clobbers a draft the user already started this session.
  useEffect(() => {
    if (!user?.id) return;
    const unseeded = bills
      .map((b) => b.id)
      .filter((id) => !seededRef.current.has(id));
    if (unseeded.length === 0) return;
    unseeded.forEach((id) => seededRef.current.add(id));

    let cancelled = false;
    (async () => {
      const { data, error } = await supabase
        .from("bill_notes")
        .select("*")
        .in("bill_id", unseeded)
        .eq("author_id", user.id)
        .order("created_at", { ascending: false });
      if (cancelled || error || !data) return;

      const latestByBill = new Map<string, DbBillNote>();
      for (const note of data as DbBillNote[]) {
        if (!latestByBill.has(note.bill_id)) {
          latestByBill.set(note.bill_id, note);
        }
      }
      if (latestByBill.size === 0) return;

      const patch: Record<string, NoteEntry> = {};
      for (const [billId, note] of latestByBill) {
        if (entriesRef.current[billId]) continue;
        patch[billId] = {
          draft: note.content,
          savedContent: note.content,
          noteId: note.id,
          status: "saved",
        };
      }
      if (Object.keys(patch).length === 0) return;
      entriesRef.current = { ...entriesRef.current, ...patch };
      setNoteEntries(entriesRef.current);
    })();

    return () => {
      cancelled = true;
    };
  }, [bills, user?.id]);

  const flushNote = useCallback(
    async (billId: string) => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      // The in-flight lock lives outside the entry: keystrokes overwrite
      // entry.status, so a status-based guard lets a second flush start
      // before the first insert returns its note id (= duplicate rows).
      if (inFlightRef.current.has(billId)) return;
      const entry = entriesRef.current[billId];
      if (!entry) return;
      const content = entry.draft.trim();
      if (!content || content === entry.savedContent) return;

      inFlightRef.current.add(billId);
      updateEntry(billId, { status: "saving" });
      try {
        let noteId = entry.noteId;
        if (noteId) {
          await updateNote.mutateAsync({ billId, noteId, content });
        } else {
          const note = await addNote.mutateAsync({ billId, content });
          noteId = note.id;
        }
        const latestDraft = entriesRef.current[billId]?.draft ?? "";
        updateEntry(billId, {
          noteId,
          savedContent: content,
          status: latestDraft.trim() !== content ? "dirty" : "saved",
        });
      } catch {
        // Mutation onError already raised a toast.
        updateEntry(billId, { status: "error" });
      } finally {
        inFlightRef.current.delete(billId);
      }
      // Typing continued during the save: flush the newer draft into the
      // same row now that the note id is known. (Only after success —
      // error leaves status "error", so this cannot loop on failure.)
      if (entriesRef.current[billId]?.status === "dirty") {
        void flushNote(billId);
      }
    },
    [addNote, updateNote, updateEntry]
  );

  const handleNoteChange = useCallback(
    (billId: string, value: string) => {
      updateEntry(billId, { draft: value, status: "dirty" });
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        void flushNote(billId);
      }, NOTE_AUTOSAVE_DELAY_MS);
    },
    [flushNote, updateEntry]
  );

  // Crash insurance: flush any dirty draft when leaving the page.
  useEffect(() => {
    return () => {
      for (const [billId, entry] of Object.entries(entriesRef.current)) {
        if (entry.status === "dirty") void flushNote(billId);
      }
    };
  }, [flushNote]);

  // Track the active row by bill id; if a refetch drops it, clamp to the
  // nearest index instead of losing the cursor.
  const activeIndex = activeBillId
    ? bills.findIndex((b) => b.id === activeBillId)
    : -1;
  if (activeIndex >= 0) lastActiveIndexRef.current = activeIndex;

  useEffect(() => {
    if (bills.length === 0) return;
    if (!activeBillId || !bills.some((b) => b.id === activeBillId)) {
      const clamped = Math.min(lastActiveIndexRef.current, bills.length - 1);
      setActiveBillId(bills[clamped].id);
    }
  }, [bills, activeBillId]);

  const moveActive = useCallback(
    (delta: number) => {
      if (bills.length === 0) return;
      if (activeBillId) void flushNote(activeBillId);
      const current = bills.findIndex((b) => b.id === activeBillId);
      const base = current >= 0 ? current : lastActiveIndexRef.current;
      const next = Math.max(0, Math.min(bills.length - 1, base + delta));
      setActiveBillId(bills[next].id);
    },
    [bills, activeBillId, flushNote]
  );

  const handleSetPosition = useCallback(
    (billId: string, position: McppPositionValue) => {
      upsertPosition.mutate(
        { billId, position },
        {
          onSuccess: () => {
            setSessionPositioned((prev) => {
              const next = new Set(prev);
              next.add(billId);
              return next;
            });
          },
        }
      );
      // Rationale capture is the point — jump straight into the note.
      noteTextareaRef.current?.focus();
    },
    [upsertPosition]
  );

  const openDetail = useCallback((billId: string) => {
    setDetailBillId(billId);
    setDetailOpen(true);
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (detailOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        moveActive(1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        moveActive(-1);
      } else if (e.key >= "1" && e.key <= "4") {
        const option = POSITION_OPTIONS[Number(e.key) - 1];
        if (option && activeBillId) {
          e.preventDefault();
          handleSetPosition(activeBillId, option.value);
        }
      } else if (e.key === "Enter") {
        if (activeBillId) {
          e.preventDefault();
          noteTextareaRef.current?.focus();
        }
      } else if (e.key === "o") {
        if (activeBillId) {
          e.preventDefault();
          openDetail(activeBillId);
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [detailOpen, activeBillId, moveActive, handleSetPosition, openDetail]);

  const handleShowAllChange = (value: boolean) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set("show", "all");
        else next.delete("show");
        return next;
      },
      { replace: true }
    );
  };

  const sessionOptions = useMemo(() => {
    const byCycle = new Map(
      legislativeCycles.map((option) => [option.cycle, option] as const)
    );
    if (!byCycle.has(cycle)) {
      byCycle.set(cycle, { cycle, billCount: 0 });
    }
    return Array.from(byCycle.values()).sort((a, b) =>
      b.cycle.localeCompare(a.cycle)
    );
  }, [legislativeCycles, cycle]);

  const handleCycleChange = (nextCycle: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (nextCycle === DEFAULT_LEGISLATIVE_CYCLE) next.delete("cycle");
        else next.set("cycle", nextCycle);
        return next;
      },
      { replace: true }
    );
    setActiveBillId(null);
  };

  const feedLink =
    cycle === DEFAULT_LEGISLATIVE_CYCLE
      ? "/feed"
      : `/feed?cycle=${encodeURIComponent(cycle)}`;

  return (
    <div className="flex-1 overflow-auto">
      <div className="px-6 py-6 max-w-4xl mx-auto w-full space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              to={feedLink}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors mb-1"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to feed
            </Link>
            <h1 className="text-2xl font-bold tracking-tight">
              Backfill positions
            </h1>
            <div className="flex items-center gap-2 mt-2">
              <span className="text-sm text-muted-foreground">
                Michigan Legislature ·
              </span>
              <Select value={cycle} onValueChange={handleCycleChange}>
                <SelectTrigger className="h-8 w-[150px] text-xs">
                  <SelectValue placeholder="Session" />
                </SelectTrigger>
                <SelectContent>
                  {sessionOptions.map(({ cycle: optionCycle, billCount }) => (
                    <SelectItem key={optionCycle} value={optionCycle}>
                      {billCount > 0
                        ? `${formatCycleLabel(optionCycle)} (${billCount.toLocaleString()})`
                        : formatCycleLabel(optionCycle)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">
                · most relevant first
              </span>
            </div>
          </div>
          <div className="text-right space-y-1">
            <p className="text-sm font-medium">
              {stats
                ? `${stats.totalPositioned.toLocaleString()} of ${stats.totalTracked.toLocaleString()} positioned`
                : " "}
            </p>
            <p className="text-xs text-muted-foreground">
              {sessionPositioned.size} positioned this session
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <Switch
                id="backfill-show-all"
                checked={showAll}
                onCheckedChange={handleShowAllChange}
              />
              <Label
                htmlFor="backfill-show-all"
                className="text-xs text-muted-foreground cursor-pointer"
              >
                Show positioned
              </Label>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground border rounded-md bg-muted/40 px-3 py-2">
          <span className="font-medium text-foreground">Keyboard:</span> ↑↓ or
          j/k navigate · 1–4 set position · Enter edit note · ⌘Enter save note
          &amp; next bill · o open details
        </p>

        {error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Failed to load bills. Check your connection and try again.
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-lg" />
            ))}
          </div>
        ) : bills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
            <FileText className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-base font-medium mb-2">
              All caught up
            </h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              Every loaded bill in this view already has a position. Toggle
              “Show positioned” to review existing calls.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {bills.map((bill) => {
              const entry = noteEntries[bill.id] ?? EMPTY_ENTRY;
              const isActive = bill.id === activeBillId;
              return (
                <BackfillRow
                  key={bill.id}
                  bill={bill}
                  isActive={isActive}
                  noteDraft={entry.draft}
                  noteStatus={entry.status}
                  positionPending={isActive && upsertPosition.isPending}
                  onActivate={() => {
                    if (activeBillId && activeBillId !== bill.id) {
                      void flushNote(activeBillId);
                    }
                    setActiveBillId(bill.id);
                  }}
                  onSetPosition={(position) =>
                    handleSetPosition(bill.id, position)
                  }
                  onNoteChange={(value) => handleNoteChange(bill.id, value)}
                  onNoteFlush={() => void flushNote(bill.id)}
                  onNoteAdvance={() => moveActive(1)}
                  onOpenDetail={() => openDetail(bill.id)}
                  noteTextareaRef={(el) => {
                    if (isActive) noteTextareaRef.current = el;
                  }}
                />
              );
            })}
          </div>
        )}

        {hasNextPage && (
          <div className="flex items-center justify-center pt-2">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 text-muted-foreground"
              disabled={isFetchingNextPage}
              onClick={() => fetchNextPage()}
            >
              {isFetchingNextPage ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Circle className="h-2 w-2 fill-current" />
              )}
              Load more bills ({bills.length.toLocaleString()} of{" "}
              {totalCount.toLocaleString()})
            </Button>
          </div>
        )}
      </div>

      <BillDetailSheet
        billId={detailBillId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
}

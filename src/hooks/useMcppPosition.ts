import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type {
  BillDepartment,
  BillPriority,
  DbBillNote,
  DbMcppPosition,
  FeedBill,
  McppPositionValue,
} from "@/data/bills";
import { fetchProfileLabels, type BillDetailData } from "@/hooks/useBillDetail";

export interface UpsertMcppPositionInput {
  billId: string;
  position?: McppPositionValue | null;
  priority?: BillPriority | null;
  department?: BillDepartment | null;
  isPublished?: boolean | null;
  isWatched?: boolean;
}

function patchFeedBill(
  bill: FeedBill,
  patch: UpsertMcppPositionInput,
  meta?: Pick<FeedBill, "positionSetBy" | "positionSetAt">
): FeedBill {
  return {
    ...bill,
    position: patch.position !== undefined ? patch.position : bill.position,
    priority: patch.priority !== undefined ? patch.priority : bill.priority,
    department:
      patch.department !== undefined ? patch.department : bill.department,
    isPublished:
      patch.isPublished !== undefined ? patch.isPublished : bill.isPublished,
    isWatched:
      patch.isWatched !== undefined ? patch.isWatched : bill.isWatched,
    positionSetBy:
      meta?.positionSetBy !== undefined
        ? meta.positionSetBy
        : bill.positionSetBy,
    positionSetAt:
      meta?.positionSetAt !== undefined
        ? meta.positionSetAt
        : bill.positionSetAt,
  };
}

function sortNotesPinnedFirst(notes: DbBillNote[]): DbBillNote[] {
  return [...notes].sort((a, b) => {
    const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
    if (pinDiff !== 0) return pinDiff;
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });
}

export function useUpsertMcppPosition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertMcppPositionInput): Promise<DbMcppPosition> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const payload: {
        bill_id: string;
        set_at: string;
        set_by?: string | null;
        position?: McppPositionValue | null;
        priority?: BillPriority | null;
        department?: BillDepartment[];
        is_published?: boolean | null;
        is_watched?: boolean;
      } = {
        bill_id: input.billId,
        set_at: new Date().toISOString(),
      };
      if (user?.id) payload.set_by = user.id;
      if (input.position !== undefined) payload.position = input.position;
      if (input.priority !== undefined) payload.priority = input.priority;
      // Single-select in, one-element array out: the array shape is confined to
      // this line so nothing else in the app deals with it (BT-36).
      if (input.department !== undefined) {
        payload.department = input.department ? [input.department] : [];
      }
      if (input.isPublished !== undefined) {
        payload.is_published = input.isPublished;
      }
      if (input.isWatched !== undefined) {
        payload.is_watched = input.isWatched;
      }

      const { data, error } = await supabase
        .from("mcpp_positions")
        .upsert(payload, { onConflict: "bill_id" })
        .select(
          "position, priority, department, is_published, is_watched, set_by, set_at"
        )
        .single();

      if (error) throw error;
      return data as DbMcppPosition;
    },
    onSuccess: async (data, variables) => {
      const meta = {
        positionSetBy: data.set_by ?? null,
        positionSetAt: data.set_at ?? null,
      };

      // The Positioned and High priority tiles count these fields; the feed
      // pages are patched in place below, but the counts must be refetched.
      if (variables.priority !== undefined || variables.position !== undefined) {
        void queryClient.invalidateQueries({ queryKey: ["bills", "stats"] });
      }

      // Patch infinite feed pages in place for snappy UI.
      queryClient.setQueriesData(
        { queryKey: ["bills", "feed"] },
        (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const feed = old as {
            pages?: Array<{ bills: FeedBill[]; [k: string]: unknown }>;
            pageParams?: unknown[];
          };
          if (!feed.pages) return old;
          return {
            ...feed,
            pages: feed.pages.map((page) => ({
              ...page,
              bills: page.bills.map((b) =>
                b.id === variables.billId
                  ? patchFeedBill(b, variables, meta)
                  : b
              ),
            })),
          };
        }
      );

      let positionSetterLabel: string | null | undefined;
      if (data.set_by) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("name, email")
          .eq("id", data.set_by)
          .maybeSingle();
        positionSetterLabel =
          profile?.name?.trim() ||
          profile?.email?.trim() ||
          null;
      }

      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            bill: patchFeedBill(old.bill, variables, meta),
            positionSetterLabel:
              positionSetterLabel !== undefined
                ? positionSetterLabel
                : old.positionSetterLabel,
          };
        }
      );
    },
    onError: (error: Error) => {
      // A rejected value names the table too, so check it before the
      // missing-table case or a new priority reads as a Position failure.
      if (error.message?.includes("mcpp_positions_priority_check")) {
        toast.error(
          "Priority save failed — this priority needs the latest Bill Tracker migration."
        );
        return;
      }
      toast.error(
        error.message?.includes("mcpp_positions") ||
          error.message?.includes("schema cache")
          ? "Position save failed — apply the mcpp_positions migration first."
          : error.message || "Failed to save position"
      );
    },
  });
}

export function useAddBillNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      content: string;
    }): Promise<DbBillNote> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user?.id) {
        throw new Error("Sign in required to add notes");
      }

      const { data, error } = await supabase
        .from("bill_notes")
        .insert({
          bill_id: input.billId,
          content: input.content.trim(),
          author_id: user.id,
        })
        .select("*")
        .single();

      if (error) throw error;
      const note = data as DbBillNote & { is_pinned?: boolean | null };
      return { ...note, is_pinned: Boolean(note.is_pinned) };
    },
    onSuccess: (note, variables) => {
      const key = ["bills", "detail", variables.billId];
      queryClient.setQueryData(key, (old: BillDetailData | undefined) => {
        if (!old) return old;
        return {
          ...old,
          notes: sortNotesPinnedFirst([note, ...(old.notes ?? [])]),
        };
      });
      // A first note from this user has no author label cached yet.
      const cached = queryClient.getQueryData<BillDetailData>(key);
      if (cached && !cached.noteAuthors?.[note.author_id]) {
        void fetchProfileLabels([note.author_id]).then((labels) => {
          queryClient.setQueryData(key, (old: BillDetailData | undefined) =>
            old ? { ...old, noteAuthors: { ...old.noteAuthors, ...labels } } : old
          );
        });
      }
    },
    onError: (error: Error) => {
      toast.error(
        error.message?.includes("bill_notes") ||
          error.message?.includes("schema cache")
          ? "Note save failed — apply the bill_notes migration first."
          : error.message || "Failed to save note"
      );
    },
  });
}

export function useUpdateBillNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      noteId: string;
      content: string;
    }): Promise<DbBillNote> => {
      const { data, error } = await supabase
        .from("bill_notes")
        .update({ content: input.content.trim() })
        .eq("id", input.noteId)
        .eq("bill_id", input.billId)
        .select("*")
        .single();

      if (error) {
        // .single() found no row: the note was deleted elsewhere.
        if (error.code === "PGRST116") {
          throw new Error("This note no longer exists.");
        }
        throw error;
      }
      const note = data as DbBillNote & { is_pinned?: boolean | null };
      return { ...note, is_pinned: Boolean(note.is_pinned) };
    },
    onSuccess: (note, variables) => {
      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            notes: sortNotesPinnedFirst(
              (old.notes ?? []).map((n) => (n.id === note.id ? note : n))
            ),
          };
        }
      );
    },
    onError: (error: Error, variables) => {
      toast.error(
        error.message?.includes("bill_notes") ||
          error.message?.includes("schema cache")
          ? "Note save failed — apply the bill_notes migration first."
          : error.message || "Failed to update note"
      );
      // Show what the server really has, e.g. a note removed in another tab.
      void queryClient.invalidateQueries({
        queryKey: ["bills", "detail", variables.billId],
      });
    },
  });
}

export function useDeleteBillNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      noteId: string;
    }): Promise<void> => {
      const { data, error } = await supabase
        .from("bill_notes")
        .delete()
        .eq("id", input.noteId)
        .eq("bill_id", input.billId)
        .select("id");

      if (error) throw error;
      if (data?.length) return;
      // Nothing deleted: RLS skips other users' notes silently. A note that is
      // already gone counts as deleted, so clearing it twice is harmless.
      const { data: stillThere } = await supabase
        .from("bill_notes")
        .select("id")
        .eq("id", input.noteId)
        .maybeSingle();
      if (stillThere) throw new Error("You can only delete your own notes.");
    },
    onSuccess: (_data, variables) => {
      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            notes: (old.notes ?? []).filter((n) => n.id !== variables.noteId),
          };
        }
      );
    },
    onError: (error: Error, variables) => {
      toast.error(
        error.message?.includes("bill_notes") ||
          error.message?.includes("schema cache")
          ? "Note delete failed — apply the bill_notes migration first."
          : error.message || "Failed to delete note"
      );
      // Show what the server really has, e.g. a note removed in another tab.
      void queryClient.invalidateQueries({
        queryKey: ["bills", "detail", variables.billId],
      });
    },
  });
}

export function useToggleBillNotePin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      noteId: string;
      isPinned: boolean;
    }): Promise<DbBillNote> => {
      const { data, error } = await supabase
        .from("bill_notes")
        .update({ is_pinned: input.isPinned })
        .eq("id", input.noteId)
        .eq("bill_id", input.billId)
        .select("*")
        .single();

      if (error) throw error;
      const note = data as DbBillNote & { is_pinned?: boolean | null };
      return { ...note, is_pinned: Boolean(note.is_pinned) };
    },
    onSuccess: (note, variables) => {
      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            notes: sortNotesPinnedFirst(
              (old.notes ?? []).map((n) => (n.id === note.id ? note : n))
            ),
          };
        }
      );
    },
    onError: (error: Error) => {
      toast.error(
        error.message?.includes("is_pinned") ||
          error.message?.includes("schema cache")
          ? "Pin failed — apply the bill_notes.is_pinned migration first."
          : error.message || "Failed to update note"
      );
    },
  });
}

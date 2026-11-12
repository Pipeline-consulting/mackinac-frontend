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
  /**
   * The bill's full set of departments; empty clears it. Already in taxonomy
   * order: the picker produces them that way and reads normalize them again.
   */
  departments?: BillDepartment[];
  isWatched?: boolean;
}

function patchFeedBill(
  bill: FeedBill,
  patch: Omit<UpsertMcppPositionInput, "billId">,
  meta?: Pick<FeedBill, "positionSetBy" | "positionSetAt">
): FeedBill {
  return {
    ...bill,
    position: patch.position !== undefined ? patch.position : bill.position,
    priority: patch.priority !== undefined ? patch.priority : bill.priority,
    departments:
      patch.departments !== undefined
        ? patch.departments
        : bill.departments,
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

type McppPatch = Omit<UpsertMcppPositionInput, "billId">;

type McppPayload = {
  bill_id: string;
  set_at: string;
  set_by?: string | null;
  position?: McppPositionValue | null;
  priority?: BillPriority | null;
  department?: BillDepartment[];
  is_watched?: boolean;
};

function buildMcppPayload(
  billId: string,
  patch: McppPatch,
  userId: string | undefined,
  setAt: string
): McppPayload {
  const payload: McppPayload = { bill_id: billId, set_at: setAt };
  if (userId) payload.set_by = userId;
  if (patch.position !== undefined) payload.position = patch.position;
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.departments !== undefined) {
    payload.department = patch.departments;
  }
  if (patch.isWatched !== undefined) {
    payload.is_watched = patch.isWatched;
  }
  return payload;
}

/** Feed pages, detail sheets and counts after the same patch saved on `billIds`. */
async function applyMcppPatchToCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  billIds: string[],
  patch: McppPatch,
  saved: Pick<DbMcppPosition, "set_by" | "set_at">
) {
  const meta = {
    positionSetBy: saved.set_by ?? null,
    positionSetAt: saved.set_at ?? null,
  };
  const ids = new Set(billIds);

  // The Positioned and High priority tiles count these fields; the feed
  // pages are patched in place below, but the counts must be refetched.
  if (patch.priority !== undefined || patch.position !== undefined) {
    void queryClient.invalidateQueries({ queryKey: ["bills", "stats"] });
  }
  // Package rows and the apply-to-package dialog show these values too.
  void queryClient.invalidateQueries({ queryKey: ["bills", "tie-bar-members"] });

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
            ids.has(b.id) ? patchFeedBill(b, patch, meta) : b
          ),
        })),
      };
    }
  );

  // A list filtered by department (the feed's filter, My departments in
  // PIP-1525) may now gain or lose this bill. Marked stale after the patch
  // above, which marks data fresh; not refetched, so an open feed does not
  // drop the card under the user. The next visit reloads.
  if (patch.departments !== undefined) {
    void queryClient.invalidateQueries({
      queryKey: ["bills", "feed"],
      predicate: (query) => {
        const filters = query.queryKey[2] as { department?: unknown[] } | undefined;
        return Array.isArray(filters?.department) && filters.department.length > 0;
      },
      refetchType: "none",
    });
  }

  let positionSetterLabel: string | null | undefined;
  if (saved.set_by) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("name, email")
      .eq("id", saved.set_by)
      .maybeSingle();
    positionSetterLabel =
      profile?.name?.trim() ||
      profile?.email?.trim() ||
      null;
  }

  for (const billId of ids) {
    queryClient.setQueryData(
      ["bills", "detail", billId],
      (old: BillDetailData | undefined) => {
        if (!old) return old;
        return {
          ...old,
          bill: patchFeedBill(old.bill, patch, meta),
          positionSetterLabel:
            positionSetterLabel !== undefined
              ? positionSetterLabel
              : old.positionSetterLabel,
        };
      }
    );
  }
}

function toastMcppError(error: Error) {
  // The department rules (PIP-1523): a department removed or deleted while
  // this list was open.
  if (/Department \S+ has been removed|Unknown department/.test(error.message ?? "")) {
    toast.error(
      "One of those departments was just removed. Reopen the department list to see the current ones."
    );
    return;
  }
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
}

export function useUpsertMcppPosition() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertMcppPositionInput): Promise<DbMcppPosition> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data, error } = await supabase
        .from("mcpp_positions")
        .upsert(
          buildMcppPayload(input.billId, input, user?.id, new Date().toISOString()),
          { onConflict: "bill_id" }
        )
        .select(
          "position, priority, department, is_watched, set_by, set_at"
        )
        .single();

      if (error) throw error;
      return data as DbMcppPosition;
    },
    onSuccess: async (data, variables) => {
      await applyMcppPatchToCaches(queryClient, [variables.billId], variables, data);
    },
    onError: toastMcppError,
  });
}

export interface UpsertMcppPackageInput {
  billIds: string[];
  patch: Pick<UpsertMcppPositionInput, "position" | "priority" | "departments">;
  /**
   * Departments per bill, when they differ: a department an admin has removed
   * stays only on the bills that already have it (PIP-1523). Still one
   * statement.
   */
  departmentsByBill?: Record<string, BillDepartment[]>;
}

function patchFor(input: UpsertMcppPackageInput, billId: string): UpsertMcppPackageInput["patch"] {
  const departments = input.departmentsByBill?.[billId];
  return departments ? { ...input.patch, departments } : input.patch;
}

/**
 * The same position, priority or department on several bills (a tie-barred
 * package, PIP-1316) in one statement, so they either all save or none do.
 * Each row records who set it and when, as a single-bill save does.
 */
export function useUpsertMcppPackage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: UpsertMcppPackageInput): Promise<DbMcppPosition> => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      const setAt = new Date().toISOString();
      const payload = [...new Set(input.billIds)].map((billId) =>
        buildMcppPayload(billId, patchFor(input, billId), user?.id, setAt)
      );

      const { data, error } = await supabase
        .from("mcpp_positions")
        .upsert(payload, { onConflict: "bill_id" })
        .select("set_by, set_at");

      if (error) throw error;
      // One statement, so a short count should not happen; if it ever does,
      // say so rather than report the whole package as saved.
      if ((data?.length ?? 0) !== payload.length) {
        throw new Error(
          `Saved ${data?.length ?? 0} of ${payload.length} bills. Reload the bill to check the package.`
        );
      }
      return (data?.[0] ?? { set_by: user?.id ?? null, set_at: setAt }) as DbMcppPosition;
    },
    onSuccess: async (data, variables) => {
      if (!variables.departmentsByBill) {
        await applyMcppPatchToCaches(queryClient, variables.billIds, variables.patch, data);
        return;
      }
      // Bills with the same departments share a cache patch.
      const groups = new Map<string, string[]>();
      for (const billId of variables.billIds) {
        const key = JSON.stringify(patchFor(variables, billId).departments ?? null);
        groups.set(key, [...(groups.get(key) ?? []), billId]);
      }
      for (const billIds of groups.values()) {
        await applyMcppPatchToCaches(queryClient, billIds, patchFor(variables, billIds[0]), data);
      }
    },
    onError: toastMcppError,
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

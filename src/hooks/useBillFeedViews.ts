import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export interface BillFeedView {
  id: string;
  name: string;
  /** Canonical feed query string, see `canonicalFeedQuery`. */
  query: string;
  isDefault: boolean;
}

export const BILL_FEED_VIEW_NAME_MAX = 60;

/** Trim and collapse internal whitespace. Empty when there is nothing to save. */
export function normalizeViewName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

// Code or status only: a constraint error (e.g. a duplicate name) mentions the
// table's index name in its message, which must not read as "not migrated". A
// write to a missing table is a bare 404 with no code.
function isMissingFeedTable(error: { code?: string; status?: number } | null) {
  return (
    error?.code === "PGRST205" || error?.code === "42P01" || error?.status === 404
  );
}

function useUserId(): string | undefined {
  const { user } = useAuth();
  return user?.id;
}

// The user id is part of every key: logging out does not clear the query cache,
// so a second account in the same tab must never see the first one's views.
const stateKey = (userId?: string) => ["bill-feed", userId, "state"] as const;
const viewsKey = (userId?: string) => ["bill-feed", userId, "views"] as const;

/**
 * The query string the user last left the feed on. `null` means nothing was ever
 * saved (or the table is not migrated yet); `""` means they cleared everything.
 *
 * Within a tab the cache is the source of truth (saves write it first), so a
 * quick return to the feed cannot read back a row an in-flight save has not
 * replaced yet. After a minute it refetches, picking up other devices.
 */
export function useBillFeedState() {
  const userId = useUserId();

  return useQuery({
    queryKey: stateKey(userId),
    enabled: Boolean(userId),
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from("bill_feed_state")
        .select("last_query")
        .eq("user_id", userId!)
        .maybeSingle();
      if (error) {
        if (isMissingFeedTable(error)) return null;
        throw error;
      }
      return data?.last_query ?? null;
    },
  });
}

// Saves go out one at a time, in order. Parallel upserts can commit out of
// order and leave an older query as the last state. Module scope so a save
// from a feed that just unmounted still runs before the next mount's.
let saveQueue: Promise<unknown> = Promise.resolve();

/**
 * Remember `query` as the user's last feed state. The cache is updated first so
 * coming straight back to the feed restores it. A failed write is not worth
 * interrupting the user for; the next change saves again.
 */
export function useSaveBillFeedState() {
  const userId = useUserId();
  const queryClient = useQueryClient();

  return useCallback(
    (query: string) => {
      if (!userId) return;
      queryClient.setQueryData(stateKey(userId), query);
      saveQueue = saveQueue.then(() =>
        supabase
          .from("bill_feed_state")
          .upsert(
            { user_id: userId, last_query: query, updated_at: new Date().toISOString() },
            { onConflict: "user_id" }
          )
          .then(
            () => undefined,
            () => undefined
          )
      );
    },
    [userId, queryClient]
  );
}

/** The signed-in user's saved views, oldest first. Empty when the table is not migrated yet. */
export function useBillFeedViews() {
  const userId = useUserId();

  return useQuery({
    queryKey: viewsKey(userId),
    enabled: Boolean(userId),
    staleTime: 30_000,
    retry: 1,
    queryFn: async (): Promise<BillFeedView[]> => {
      const { data, error } = await supabase
        .from("bill_feed_views")
        .select("id, name, query, is_default")
        .order("created_at", { ascending: true });
      if (error) {
        if (isMissingFeedTable(error)) return [];
        throw error;
      }
      return (data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        query: row.query,
        isDefault: row.is_default,
      }));
    },
  });
}

function useRefreshViews() {
  const userId = useUserId();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: viewsKey(userId) });
}

function viewErrorMessage(
  error: { message?: string; code?: string; status?: number },
  name: string,
  fallback: string
) {
  if (isMissingFeedTable(error)) {
    return "Saved views aren't available until the saved-views migration is applied.";
  }
  if (error.code === "23505") return `You already have a view named "${name}".`;
  return error.message || fallback;
}

export function useCreateBillFeedView() {
  const userId = useUserId();
  const refresh = useRefreshViews();

  return useMutation({
    mutationFn: async (input: { name: string; query: string }) => {
      const name = normalizeViewName(input.name);
      if (!name) throw new Error("Enter a name for this view.");
      if (name.length > BILL_FEED_VIEW_NAME_MAX) {
        throw new Error(`Names can be at most ${BILL_FEED_VIEW_NAME_MAX} characters.`);
      }
      if (!input.query) throw new Error("Set a filter or sort first, then save the view.");
      if (!userId) throw new Error("Sign in to save a view.");

      const { error, status } = await supabase
        .from("bill_feed_views")
        .insert({ user_id: userId, name, query: input.query });
      if (error) throw Object.assign(new Error(error.message), { code: error.code, status });
      return name;
    },
    onSuccess: (name) => {
      toast.success(`Saved view "${name}".`);
      return refresh();
    },
    onError: (error: Error & { code?: string; status?: number }, input) => {
      toast.error(viewErrorMessage(error, normalizeViewName(input.name), "Could not save that view."));
    },
  });
}

export function useRenameBillFeedView() {
  const refresh = useRefreshViews();

  return useMutation({
    mutationFn: async (input: { id: string; name: string }) => {
      const name = normalizeViewName(input.name);
      if (!name) throw new Error("Enter a name for this view.");
      if (name.length > BILL_FEED_VIEW_NAME_MAX) {
        throw new Error(`Names can be at most ${BILL_FEED_VIEW_NAME_MAX} characters.`);
      }
      const { error } = await supabase
        .from("bill_feed_views")
        .update({ name, updated_at: new Date().toISOString() })
        .eq("id", input.id);
      if (error) throw error;
    },
    onSuccess: () => refresh(),
    onError: (error: Error & { code?: string }, input) => {
      toast.error(viewErrorMessage(error, normalizeViewName(input.name), "Could not rename that view."));
    },
  });
}

export function useDeleteBillFeedView() {
  const refresh = useRefreshViews();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("bill_feed_views").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => refresh(),
    onError: (error: Error) => {
      toast.error(error.message || "Could not delete that view.");
    },
  });
}

/** Make `id` the default view, or pass `null` to have no default. */
export function useSetDefaultBillFeedView() {
  const userId = useUserId();
  const refresh = useRefreshViews();

  return useMutation({
    mutationFn: async (id: string | null) => {
      if (!userId) throw new Error("Sign in to change your default view.");
      // One row at a time: the unique index allows a single default per user, so
      // the old one has to be cleared before the new one is set.
      const cleared = await supabase
        .from("bill_feed_views")
        .update({ is_default: false })
        .eq("user_id", userId)
        .eq("is_default", true);
      if (cleared.error) throw cleared.error;
      if (!id) return;
      const { error } = await supabase
        .from("bill_feed_views")
        .update({ is_default: true, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    },
    onSettled: () => refresh(),
    onError: (error: Error) => {
      toast.error(error.message || "Could not change your default view.");
    },
  });
}

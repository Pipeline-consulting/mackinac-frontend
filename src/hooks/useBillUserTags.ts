import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export interface BillUserTag {
  id: string;
  name: string;
}

export const BILL_TAG_NAME_MAX = 40;

/** Trim and collapse internal whitespace. Empty when there is nothing to save. */
export function normalizeTagName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

function isMissingBillTagTable(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const msg = (error.message ?? "").toLowerCase();
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    msg.includes("bill_user_tags") ||
    msg.includes("bill_user_tag_bills")
  );
}

type TagEmbed =
  | { id: string; name: string }
  | { id: string; name: string }[]
  | null;

function tagFromEmbed(embedded: TagEmbed): BillUserTag | null {
  const tag = Array.isArray(embedded) ? embedded[0] : embedded;
  if (!tag?.id || !tag.name) return null;
  return { id: tag.id, name: tag.name };
}

/** Saved tag names for the signed-in user. Empty when the tables are not migrated yet. */
export function useUserBillTags() {
  return useQuery({
    queryKey: ["bill-user-tags", "catalog"],
    queryFn: async (): Promise<BillUserTag[]> => {
      const { data, error } = await supabase
        .from("bill_user_tags")
        .select("id, name")
        .order("name", { ascending: true });
      if (error) {
        if (isMissingBillTagTable(error)) return [];
        throw error;
      }
      return (data ?? []) as BillUserTag[];
    },
    staleTime: 30_000,
  });
}

/**
 * Tags on the given bills, for the signed-in user only (RLS).
 * A missing table leaves every bill untagged instead of failing the feed.
 */
export function useBillTagsForBills(billIds: string[]) {
  const ids = [...new Set(billIds.filter(Boolean))].sort();

  return useQuery({
    queryKey: ["bill-user-tags", "bills", ids],
    enabled: ids.length > 0,
    queryFn: async (): Promise<Record<string, BillUserTag[]>> => {
      const { data, error } = await supabase
        .from("bill_user_tag_bills")
        .select("bill_id, bill_user_tags(id, name)")
        .in("bill_id", ids);
      if (error) {
        if (isMissingBillTagTable(error)) return {};
        throw error;
      }

      const grouped: Record<string, BillUserTag[]> = {};
      for (const row of data ?? []) {
        const tag = tagFromEmbed(row.bill_user_tags as TagEmbed);
        if (!tag) continue;
        const list = grouped[row.bill_id] ?? [];
        list.push(tag);
        grouped[row.bill_id] = list;
      }
      for (const list of Object.values(grouped)) {
        list.sort((a, b) => a.name.localeCompare(b.name));
      }
      return grouped;
    },
    staleTime: 30_000,
  });
}

async function findOrCreateTag(name: string, userId: string): Promise<BillUserTag> {
  const { data: existing, error: listError } = await supabase
    .from("bill_user_tags")
    .select("id, name")
    .eq("user_id", userId);
  if (listError) throw listError;

  const match = (existing ?? []).find(
    (tag) => tag.name.trim().toLowerCase() === name.toLowerCase()
  );
  if (match) return match;

  const { data, error } = await supabase
    .from("bill_user_tags")
    .insert({ user_id: userId, name })
    .select("id, name")
    .single();
  if (!error && data) return data;

  if (error?.code === "23505") {
    const { data: again, error: againError } = await supabase
      .from("bill_user_tags")
      .select("id, name")
      .eq("user_id", userId);
    if (againError) throw againError;
    const raced = (again ?? []).find(
      (tag) => tag.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (raced) return raced;
  }
  throw error ?? new Error("Could not save that tag.");
}

function refreshTagQueries(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  void queryClient.invalidateQueries({ queryKey: ["bill-user-tags"] });
  void queryClient.invalidateQueries({ queryKey: ["bills", "feed"] });
}

export function useAssignBillTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { billId: string; name: string }) => {
      const name = normalizeTagName(input.name);
      if (!name) throw new Error("Enter a tag name.");
      if (name.length > BILL_TAG_NAME_MAX) {
        throw new Error(`Tags can be at most ${BILL_TAG_NAME_MAX} characters.`);
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in to tag a bill.");

      const tag = await findOrCreateTag(name, user.id);
      const { error } = await supabase
        .from("bill_user_tag_bills")
        .insert({ tag_id: tag.id, bill_id: input.billId });
      if (error && error.code !== "23505") throw error;
      return tag;
    },
    onSuccess: () => refreshTagQueries(queryClient),
    onError: (error: Error) => {
      if (isMissingBillTagTable(error)) {
        toast.error("Tags aren't available until the bill-tags migration is applied.");
        return;
      }
      toast.error(error.message || "Could not add that tag.");
    },
  });
}

export function useUnassignBillTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { billId: string; tagId: string }) => {
      const { error } = await supabase
        .from("bill_user_tag_bills")
        .delete()
        .eq("tag_id", input.tagId)
        .eq("bill_id", input.billId);
      if (error) throw error;
    },
    onSuccess: () => refreshTagQueries(queryClient),
    onError: (error: Error) => {
      toast.error(error.message || "Could not remove that tag.");
    },
  });
}

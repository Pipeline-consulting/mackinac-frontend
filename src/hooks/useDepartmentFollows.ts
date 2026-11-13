import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
// Untyped client: `bill_department_follows` is not in the generated types
// until they are regenerated after its migration.
import { supabase } from "@/lib/supabase";
import { isMissingTable } from "@/lib/supabaseErrors";
import { followChanges } from "@/lib/departmentFollows";
import { DEPARTMENTS_QUERY_KEY } from "@/hooks/useDepartments";

const followsKey = (userId: string | undefined) => ["department-follows", userId ?? null] as const;

/**
 * The departments this user follows (PIP-1525), as slugs. Null while the
 * table's migration has not run, so the page can say following is not ready.
 */
export function useDepartmentFollows(userId: string | undefined) {
  return useQuery({
    queryKey: followsKey(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<string[] | null> => {
      const { data, error } = await supabase
        .from("bill_department_follows")
        .select("department")
        .eq("user_id", userId!)
        .order("created_at", { ascending: true });
      if (error) {
        if (isMissingTable(error)) return null;
        throw error;
      }
      return (data ?? []).map((row) => row.department as string);
    },
    staleTime: 60_000,
  });
}

const DEPARTMENT_REMOVED = "DEPARTMENT_REMOVED";

/**
 * After the policy refused new follows: when any of them is a department an
 * admin has removed, an error that says so (code DEPARTMENT_REMOVED).
 */
async function throwIfRemoved(slugs: string[]): Promise<void> {
  const { data } = await supabase
    .from("bill_departments")
    .select("label")
    .in("slug", slugs)
    .eq("is_active", false);
  const labels = (data ?? []).map((row) => row.label as string);
  if (labels.length === 0) return;
  throw Object.assign(
    new Error(
      `${labels.join(", ")} ${labels.length === 1 ? "was" : "were"} just removed from the department list. Reopen the list to see the current ones.`
    ),
    { code: DEPARTMENT_REMOVED }
  );
}

/**
 * Follow and unfollow departments: adds the new ones and removes the dropped
 * ones. Awareness only; nothing is sent to anyone.
 */
export function useSetDepartmentFollows(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ current, next }: { current: string[]; next: string[] }) => {
      if (!userId) throw new Error("Sign in to follow departments.");
      const { add, remove } = followChanges(current, next);
      // Adds first: if they fail, nothing was removed and the old set stands;
      // if the removal then fails, the user keeps an extra follow, not none.
      if (add.length > 0) {
        const { error } = await supabase
          .from("bill_department_follows")
          .upsert(
            add.map((department) => ({ user_id: userId, department })),
            { onConflict: "user_id,department", ignoreDuplicates: true }
          );
        if (error) {
          // The policy refuses both a user without the Bill Tracker and a
          // department an admin removed after the list was opened; say which.
          if (error.code === "42501") await throwIfRemoved(add);
          throw error;
        }
      }
      if (remove.length > 0) {
        const { error } = await supabase
          .from("bill_department_follows")
          .delete()
          .eq("user_id", userId)
          .in("department", remove);
        if (error) throw error;
      }
      return next;
    },
    onSuccess: (next) => {
      // The new set at once, so the picker and the list do not show the old
      // one while the refetch below runs.
      queryClient.setQueryData(followsKey(userId), next);
      toast.success(
        next.length === 0
          ? "You no longer follow any departments."
          : `Saved. You follow ${next.length} ${next.length === 1 ? "department" : "departments"}.`
      );
    },
    onError: (error: Error & { code?: string }) => {
      if (error.code === DEPARTMENT_REMOVED) {
        void queryClient.invalidateQueries({ queryKey: DEPARTMENTS_QUERY_KEY });
      }
      toast.error(
        error.code === "42501"
          ? "Only Bill Tracker users can follow departments."
          : error.message || "Could not save the departments you follow."
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: followsKey(userId) }),
  });
}

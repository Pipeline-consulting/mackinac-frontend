import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
// Untyped client: `project_archives` is not in the generated types until they
// are regenerated after its migration.
import { supabase } from "@/lib/supabase";
import { isMissingTable } from "@/lib/supabaseErrors";
import { useAuth } from "@/contexts/AuthContext";

const archivesKey = (userId: string | undefined) => ["project-archives", userId ?? null] as const;

/** `ids` with `projectId` archived or not, the rest unchanged. */
function setArchived(ids: string[] | null | undefined, projectId: string, archived: boolean): string[] {
  const rest = (ids ?? []).filter((id) => id !== projectId);
  return archived ? [...rest, projectId] : rest;
}
const NONE: ReadonlySet<string> = new Set();

/**
 * The projects this person archived out of their own Projects list (PIP-1636),
 * and actions to archive and restore one. Each change shows at once and is
 * put back if the save fails. `ready` is false while the table's migration has
 * not run, so the page can leave the archive controls out.
 */
export function useProjectArchives() {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const key = archivesKey(userId);
  const changeKey = [...key, "change"] as const;

  const query = useQuery({
    queryKey: key,
    enabled: Boolean(userId),
    queryFn: async (): Promise<string[] | null> => {
      // Row level security returns this person's rows only.
      const { data, error } = await supabase.from("project_archives").select("project_id");
      if (error) {
        if (isMissingTable(error)) return null;
        throw error;
      }
      return (data ?? []).map((row) => row.project_id as string);
    },
    staleTime: 60_000,
    // The Supabase client already retries a network error or a 503 three times,
    // so one more try here is enough before the page says the load failed.
    retry: 1,
    // A failed load is not started again just because another component that
    // reads this list mounts (opening Projects, say): that would clear the error
    // and the message with it. A window focus or a reload still tries again.
    retryOnMount: false,
  });

  const change = useMutation({
    mutationKey: changeKey,
    mutationFn: async ({ projectId, archive }: { projectId: string; archive: boolean; title: string }) => {
      if (!userId) throw new Error("Sign in to archive projects.");
      const { error } = archive
        ? await supabase
            .from("project_archives")
            .upsert({ user_id: userId, project_id: projectId }, { onConflict: "user_id,project_id", ignoreDuplicates: true })
        : await supabase.from("project_archives").delete().eq("user_id", userId).eq("project_id", projectId);
      if (error) throw error;
    },
    onMutate: async ({ projectId, archive }) => {
      await queryClient.cancelQueries({ queryKey: key });
      const wasArchived = (queryClient.getQueryData<string[] | null>(key) ?? []).includes(projectId);
      queryClient.setQueryData<string[] | null>(key, (ids) => setArchived(ids, projectId, archive));
      return { wasArchived };
    },
    onError: (_error, { projectId, archive, title }, context) => {
      // Put back only this project, so another change made meanwhile stays.
      queryClient.setQueryData<string[] | null>(key, (ids) => setArchived(ids, projectId, context?.wasArchived ?? !archive));
      toast.error(archive ? `Could not archive "${title}".` : `Could not restore "${title}".`);
    },
    onSuccess: (_data, { projectId, archive, title }) => {
      if (archive) {
        toast.success(`Archived "${title}". It is hidden from your Projects list.`, {
          action: { label: "Undo", onClick: () => change.mutate({ projectId, archive: false, title }) },
        });
      } else {
        toast.success(`Restored "${title}" to your Projects list.`);
      }
    },
    // Refetch only when the last change in flight settles: an earlier change's
    // refetch could return before a later one is saved and undo it on screen.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: changeKey }) === 1) {
        return queryClient.invalidateQueries({ queryKey: key });
      }
    },
  });

  const archivedIds = useMemo<ReadonlySet<string>>(() => (query.data ? new Set(query.data) : NONE), [query.data]);

  return {
    /** The ids of this person's archived projects; empty until loaded or when the table is missing. */
    archivedIds,
    /** False until loaded, and while the migration has not run. */
    ready: Array.isArray(query.data),
    /** The first load is still running (not a missing table, not a failure). */
    loading: query.isLoading,
    /**
     * The list could not be loaded (not a missing table). Archived projects then
     * show as active, the safe side, and the page says so.
     */
    loadFailed: query.isError,
    isArchived: (projectId: string) => archivedIds.has(projectId),
    archive: (projectId: string, title: string) => change.mutate({ projectId, archive: true, title }),
    restore: (projectId: string, title: string) => change.mutate({ projectId, archive: false, title }),
  };
}

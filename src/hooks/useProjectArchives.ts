import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
// Untyped client: `project_archives` is not in the generated types until they
// are regenerated after its migration.
import { supabase } from "@/lib/supabase";
import { isMissingTable } from "@/lib/supabaseErrors";
import { useAuth } from "@/contexts/AuthContext";

const archivesKey = (userId: string | undefined) => ["project-archives", userId ?? null] as const;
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
  });

  const change = useMutation({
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
      const previous = queryClient.getQueryData<string[] | null>(key);
      queryClient.setQueryData<string[] | null>(key, (ids) => {
        const rest = (ids ?? []).filter((id) => id !== projectId);
        return archive ? [...rest, projectId] : rest;
      });
      return { previous };
    },
    onError: (_error, { archive, title }, context) => {
      queryClient.setQueryData(key, context?.previous ?? null);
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
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  const archivedIds = useMemo<ReadonlySet<string>>(() => (query.data ? new Set(query.data) : NONE), [query.data]);

  return {
    /** The ids of this person's archived projects; empty until loaded or when the table is missing. */
    archivedIds,
    /** False until loaded, and while the migration has not run. */
    ready: Array.isArray(query.data),
    isArchived: (projectId: string) => archivedIds.has(projectId),
    archive: (projectId: string, title: string) => change.mutate({ projectId, archive: true, title }),
    restore: (projectId: string, title: string) => change.mutate({ projectId, archive: false, title }),
  };
}

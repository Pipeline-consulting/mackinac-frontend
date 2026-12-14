import { useQuery } from "@tanstack/react-query";
import { useProjects } from "@/contexts/ProjectsContext";
import type { ProjectContents } from "@/lib/projectContents";
// Untyped client: `files` is not in the generated types.
import { supabase } from "@/lib/supabase";

const TABLES = {
  documents: "project_documents",
  libraryDocuments: "project_linked_documents",
  links: "project_links",
  files: "project_files",
  screenshots: "files",
  notes: "project_notes",
} as const;

/** How many rows a project has in a table, or null when they could not be counted. */
async function countRows(table: string, projectId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq("project_id", projectId);
  return error ? null : count;
}

/**
 * How much a project holds, counted in the database each time it is asked for:
 * the lists in ProjectsContext miss what was added elsewhere since the page
 * loaded, and rows past the API's row limit. They stand in until a count
 * arrives, and for one that fails.
 */
export function useProjectContents(projectId: string | undefined): ProjectContents {
  const projects = useProjects();
  const { data } = useQuery({
    queryKey: ["project-contents", projectId ?? null],
    enabled: Boolean(projectId),
    gcTime: 0,
    queryFn: async () => {
      const entries = await Promise.all(
        Object.entries(TABLES).map(async ([kind, table]) => [kind, await countRows(table, projectId!)] as const)
      );
      return Object.fromEntries(entries) as Record<keyof typeof TABLES, number | null>;
    },
  });
  const id = projectId ?? "";
  return {
    documents: data?.documents ?? projects.getProjectDocuments(id).length,
    libraryDocuments: data?.libraryDocuments ?? projects.getProjectLinkedDocuments(id).length,
    links: data?.links ?? projects.getProjectLinks(id).length,
    files:
      (data?.files ?? projects.getProjectFiles(id).length) +
      (data?.screenshots ?? projects.getProjectScreenshots(id).length),
    notes: data?.notes ?? projects.getProjectNotes(id).length,
  };
}

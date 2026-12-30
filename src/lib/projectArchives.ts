/**
 * Archived projects (PIP-1636): which projects a list or a picker shows.
 *
 * Archiving is per person (table `project_archives`): it hides a project from
 * that person's Projects list, sidebar and "Save to project" pickers. A picker
 * still shows an archived project that already holds the item or is the one
 * selected, so a saved state or a selection never disappears.
 *
 * Tested with node:test, so this file imports nothing.
 */

/** The projects that are not archived, plus any in `keep`, in their original order. */
export function withoutArchived<T extends { id: string }>(
  projects: readonly T[],
  archived: ReadonlySet<string>,
  keep: Iterable<string> = []
): T[] {
  if (archived.size === 0) return [...projects];
  const kept = new Set(keep);
  return projects.filter((project) => !archived.has(project.id) || kept.has(project.id));
}

/** The archived projects, in their original order. */
export function onlyArchived<T extends { id: string }>(projects: readonly T[], archived: ReadonlySet<string>): T[] {
  return projects.filter((project) => archived.has(project.id));
}

/** What a picker says when it has nothing to list: every project is archived, or there are none. */
export function emptyPickerMessage(allProjects: number, what: string): string {
  return allProjects > 0
    ? `All your projects are archived. Create one, or restore one from Projects, to save this ${what}.`
    : `No projects yet. Create one to save this ${what}.`;
}

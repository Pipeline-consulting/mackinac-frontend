/** How much a project holds, by kind. */
export interface ProjectContents {
  documents: number;
  /** Library documents saved to the project. Deleting the project leaves them in the library. */
  libraryDocuments: number;
  links: number;
  files: number;
  notes: number;
}

/** "2 documents, 1 link and 3 files": what a project holds, or "" when it is empty. */
export function describeProjectContents(contents: ProjectContents): string {
  const parts = (
    [
      [contents.documents, "document"],
      [contents.libraryDocuments, "saved library document", " (kept in the library)"],
      [contents.links, "link"],
      [contents.files, "file"],
      [contents.notes, "note"],
    ] as const
  )
    .filter(([count]) => count > 0)
    .map(([count, name, note = ""]) => `${count} ${name}${count === 1 ? "" : "s"}${note}`);
  const last = parts.pop() ?? "";
  return parts.length > 0 ? `${parts.join(", ")} and ${last}` : last;
}

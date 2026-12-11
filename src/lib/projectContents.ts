/** How much a project holds, by kind. */
export interface ProjectContents {
  documents: number;
  /** Library documents saved to the project. The library itself keeps them. */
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
      [contents.libraryDocuments, "saved library document"],
      [contents.links, "link"],
      [contents.files, "file"],
      [contents.notes, "note"],
    ] as const
  )
    .filter(([count]) => count > 0)
    .map(([count, name]) => `${count} ${name}${count === 1 ? "" : "s"}`);
  const last = parts.pop() ?? "";
  return parts.length > 0 ? `${parts.join(", ")} and ${last}` : last;
}

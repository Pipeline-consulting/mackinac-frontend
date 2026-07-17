// Merges freshly-fetched rows into existing state: adds rows not seen yet,
// and patches rows already present whose fields changed (e.g. an extension
// updating archive_status from "pending" to "success" after the initial
// insert). Rows that are unchanged keep their original reference, so
// unrelated list items never re-render or reorder. Returns the original
// array reference when nothing changed at all, so callers using this inside
// a setState updater can skip the re-render entirely.
export function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const incomingById = new Map(incoming.map((item) => [item.id, item]));
  const existingIds = new Set(existing.map((item) => item.id));

  let changed = false;
  const patched = existing.map((item) => {
    const updated = incomingById.get(item.id);
    if (updated && JSON.stringify(updated) !== JSON.stringify(item)) {
      changed = true;
      return updated;
    }
    return item;
  });

  const newItems = incoming.filter((item) => !existingIds.has(item.id));
  if (newItems.length > 0) {
    return [...newItems, ...patched];
  }

  return changed ? patched : existing;
}

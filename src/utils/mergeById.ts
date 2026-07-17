// Merges freshly-fetched rows into existing state without disturbing rows
// already present (same reference kept, no reorder/flicker) or duplicating them.
// Returns the original array reference when nothing new arrived, so callers
// using this inside a setState updater can skip the re-render entirely.
export function mergeById<T extends { id: string }>(existing: T[], incoming: T[]): T[] {
  const existingIds = new Set(existing.map((item) => item.id));
  const newItems = incoming.filter((item) => !existingIds.has(item.id));
  return newItems.length > 0 ? [...newItems, ...existing] : existing;
}

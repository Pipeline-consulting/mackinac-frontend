/**
 * PIP-1319: the bill detail opens as a side panel or a large centered view. The
 * URL says which one this is, so the larger view can be shared, and each user's
 * last choice is remembered in this browser. Only the expand control changes
 * that choice; opening someone's link does not.
 */

/** `/feed?bill_id=<uuid>&expanded=1`. Not a feed filter, so saved views leave it out. */
export const BILL_EXPANDED_PARAM = "expanded";

type PreferenceStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function preferenceKey(userId: string): string {
  return `bill-detail-expanded:${userId}`;
}

export function readExpandedPreference(storage: PreferenceStorage, userId: string): boolean {
  try {
    return storage.getItem(preferenceKey(userId)) === "1";
  } catch {
    return false;
  }
}

export function writeExpandedPreference(
  storage: PreferenceStorage,
  userId: string,
  expanded: boolean
): void {
  try {
    if (expanded) storage.setItem(preferenceKey(userId), "1");
    else storage.removeItem(preferenceKey(userId));
  } catch {
    // Private mode or blocked storage: the choice just lasts until the page closes.
  }
}

/** The link to a bill's larger view, wherever it was opened from. */
export function expandedBillUrl(origin: string, billId: string): string {
  const params = new URLSearchParams({ bill_id: billId, [BILL_EXPANDED_PARAM]: "1" });
  return `${origin}/feed?${params}`;
}

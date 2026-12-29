/**
 * The bills kept open as tabs, and the bills seen recently, in the New UI bill
 * view (PIP-1708). Both are short lists kept in the browser; these are the
 * rules for changing them.
 */
export interface BillRef {
  id: string;
  billNumber: string;
  /** The short title shown beside the number. */
  title: string;
}

export const MAX_OPEN_BILL_TABS = 8;
export const MAX_RECENT_BILLS = 15;

function sameRef(a: BillRef, b: BillRef) {
  return a.id === b.id && a.billNumber === b.billNumber && a.title === b.title;
}

/**
 * Opens a bill as a tab. A bill already open keeps its place (its label is
 * refreshed); a new one goes last, and the oldest tabs drop past `max`.
 * Returns the same array when nothing changed.
 */
export function openBillTab(tabs: BillRef[], bill: BillRef, max = MAX_OPEN_BILL_TABS): BillRef[] {
  const at = tabs.findIndex((tab) => tab.id === bill.id);
  if (at !== -1) {
    if (sameRef(tabs[at], bill)) return tabs;
    return tabs.map((tab, index) => (index === at ? bill : tab));
  }
  const next = [...tabs, bill];
  return next.length > max ? next.slice(next.length - max) : next;
}

export function closeBillTab(tabs: BillRef[], billId: string): BillRef[] {
  return tabs.some((tab) => tab.id === billId) ? tabs.filter((tab) => tab.id !== billId) : tabs;
}

/**
 * The tab to show after closing `billId`: the one to its right, else the one
 * to its left, else none.
 */
export function tabAfterClose(tabs: BillRef[], billId: string): string | null {
  const at = tabs.findIndex((tab) => tab.id === billId);
  if (at === -1) return null;
  return (tabs[at + 1] ?? tabs[at - 1])?.id ?? null;
}

/** Puts a bill first in the recent list, once, dropping the oldest past `max`. */
export function addRecentBill(recents: BillRef[], bill: BillRef, max = MAX_RECENT_BILLS): BillRef[] {
  if (recents.length > 0 && sameRef(recents[0], bill)) return recents;
  return [bill, ...recents.filter((recent) => recent.id !== bill.id)].slice(0, max);
}

/** Reads a stored list, dropping anything that is not a bill entry. */
export function parseBillRefs(raw: string | null | undefined): BillRef[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const refs: BillRef[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== "object") continue;
      const { id, billNumber, title } = entry as Record<string, unknown>;
      if (typeof id !== "string" || !id || seen.has(id)) continue;
      if (typeof billNumber !== "string") continue;
      seen.add(id);
      refs.push({ id, billNumber, title: typeof title === "string" ? title : "" });
    }
    return refs;
  } catch {
    return [];
  }
}

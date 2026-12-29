import { useCallback, useEffect, useRef, useState } from "react";
import {
  addRecentBill,
  closeBillTab,
  openBillTab,
  parseBillRefs,
  type BillRef,
} from "@/lib/billTabs";

type StorageName = "sessionStorage" | "localStorage";

function read(storage: StorageName, key: string | null): BillRef[] {
  if (!key) return [];
  try {
    return parseBillRefs(window[storage].getItem(key));
  } catch {
    return [];
  }
}

function write(storage: StorageName, key: string | null, refs: BillRef[]) {
  if (!key) return;
  try {
    window[storage].setItem(key, JSON.stringify(refs));
  } catch {
    // Storage full or blocked: the lists still work until the page reloads.
  }
}

/**
 * The bills open as tabs and the bills seen recently, for the New UI bill view
 * (PIP-1708). Per user and per browser: tabs last as long as the browser tab,
 * the recent list stays.
 */
export function useBillTabs(userId: string | undefined) {
  const tabsKey = userId ? `bill-tabs:${userId}` : null;
  const recentsKey = userId ? `bill-recents:${userId}` : null;
  const [tabs, setTabs] = useState<BillRef[]>(() => read("sessionStorage", tabsKey));
  const [recents, setRecents] = useState<BillRef[]>(() => read("localStorage", recentsKey));
  // The latest lists, so two changes in one event both build on the newest.
  const tabsRef = useRef(tabs);
  const recentsRef = useRef(recents);

  useEffect(() => {
    tabsRef.current = read("sessionStorage", tabsKey);
    recentsRef.current = read("localStorage", recentsKey);
    setTabs(tabsRef.current);
    setRecents(recentsRef.current);
  }, [tabsKey, recentsKey]);

  /** A bill is on screen: it gets a tab and goes first in the recent list. */
  const recordBill = useCallback(
    (bill: BillRef) => {
      const nextTabs = openBillTab(tabsRef.current, bill);
      if (nextTabs !== tabsRef.current) {
        tabsRef.current = nextTabs;
        setTabs(nextTabs);
        write("sessionStorage", tabsKey, nextTabs);
      }
      // Read again first: another browser tab may have added to the list.
      const storedRecents = recentsKey ? read("localStorage", recentsKey) : recentsRef.current;
      const nextRecents = addRecentBill(storedRecents, bill);
      if (nextRecents !== storedRecents || storedRecents.length !== recentsRef.current.length) {
        recentsRef.current = nextRecents;
        setRecents(nextRecents);
        write("localStorage", recentsKey, nextRecents);
      }
    },
    [tabsKey, recentsKey]
  );

  const closeTab = useCallback(
    (billId: string) => {
      const nextTabs = closeBillTab(tabsRef.current, billId);
      if (nextTabs === tabsRef.current) return;
      tabsRef.current = nextTabs;
      setTabs(nextTabs);
      write("sessionStorage", tabsKey, nextTabs);
    },
    [tabsKey]
  );

  /** A bill that no longer exists leaves both lists. */
  const forgetBill = useCallback(
    (billId: string) => {
      closeTab(billId);
      const storedRecents = recentsKey ? read("localStorage", recentsKey) : recentsRef.current;
      const nextRecents = closeBillTab(storedRecents, billId);
      if (nextRecents === storedRecents) return;
      recentsRef.current = nextRecents;
      setRecents(nextRecents);
      write("localStorage", recentsKey, nextRecents);
    },
    [closeTab, recentsKey]
  );

  return { tabs, recents, recordBill, closeTab, forgetBill };
}

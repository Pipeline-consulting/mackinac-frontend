import { useLayoutEffect, type RefObject } from "react";
import type { ReaderScrollStore } from "@/utils/readerScroll";

/**
 * Keep where the reader is scrolled in each document and sub-tab (PIP-1381).
 * Opening a statute's cross-reference in another tab and coming back puts the
 * first one where it was left. `ready` is true once the document's text is on
 * screen.
 *
 * The tab list owns the store and passes it only to readers with tabs, so the
 * position is forgotten when the tab closes and another kind of reader does not
 * leave one behind. The reader can stay mounted while its document or sub-tab
 * changes, so the position is read back per document and sub-tab.
 */
export function useRetainedScroll(
  docId: string,
  subTab: string,
  scrollRootRef: RefObject<HTMLElement>,
  ready: boolean,
  store?: ReaderScrollStore
): void {
  useLayoutEffect(() => {
    if (!store || !ready || !docId) return;
    const viewport = scrollRootRef.current?.querySelector<HTMLElement>(
      "[data-radix-scroll-area-viewport]"
    );
    if (!viewport) return;

    viewport.scrollTop = store.recall(docId, subTab);
    const remember = () => store.remember(docId, subTab, viewport.scrollTop);
    viewport.addEventListener("scroll", remember, { passive: true });
    return () => viewport.removeEventListener("scroll", remember);
  }, [docId, subTab, ready, scrollRootRef, store]);
}

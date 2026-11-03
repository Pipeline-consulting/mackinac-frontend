/**
 * Where the reader was scrolled in each open document and sub-tab (PIP-1381).
 *
 * Only the active tab's viewer is mounted, so switching to a statute's
 * cross-reference and back used to start the first one again from the top. The
 * tab list owns one store and passes it only to the readers that have a tab bar;
 * a slide-over, project tab or popout starts at the top and leaves nothing
 * behind. The key includes the sub-tab, so opening the short Summary does not
 * overwrite the Original tab's place on the page.
 */
const MAX_REMEMBERED = 50;
const KEY_SEPARATOR = "\u0000";

function positionKey(docId: string, subTab: string): string {
  return `${docId}${KEY_SEPARATOR}${subTab}`;
}

export interface ReaderScrollStore {
  /** Where the document's sub-tab was left; 0 when it was never scrolled. */
  recall(docId: string, subTab: string): number;
  remember(docId: string, subTab: string, scrollTop: number): void;
  /** Forget every sub-tab of a document (its tab was closed). */
  forget(docId: string): void;
  forgetAll(): void;
}

export function createReaderScrollStore(): ReaderScrollStore {
  const scrollTops = new Map<string, number>();

  return {
    recall(docId, subTab) {
      return scrollTops.get(positionKey(docId, subTab)) ?? 0;
    },

    remember(docId, subTab, scrollTop) {
      if (!docId) return;
      const key = positionKey(docId, subTab);
      // Re-inserted so the map stays in least-recently-moved order.
      scrollTops.delete(key);
      if (scrollTop > 0) scrollTops.set(key, scrollTop);
      if (scrollTops.size > MAX_REMEMBERED) {
        const oldest = scrollTops.keys().next().value;
        if (oldest !== undefined) scrollTops.delete(oldest);
      }
    },

    forget(docId) {
      if (!docId) return;
      const prefix = `${docId}${KEY_SEPARATOR}`;
      for (const key of scrollTops.keys()) {
        if (key.startsWith(prefix)) scrollTops.delete(key);
      }
    },

    forgetAll() {
      scrollTops.clear();
    },
  };
}

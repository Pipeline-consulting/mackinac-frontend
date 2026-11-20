import { useState, useCallback, useMemo, useRef } from 'react';
import { createReaderScrollStore } from '@/utils/readerScroll';

export interface RegulationDocumentTab {
  id: string;
  title: string;
  kind?: 'regulation';
  regulationId: string;
}

export interface FileDocumentTab {
  id: string;
  title: string;
  kind: 'file';
  fileUrl: string;
  fileName: string;
}

export type DocumentTab = RegulationDocumentTab | FileDocumentTab;

/** Opens a document in a tab beside the one being read (a statute's cross-reference, PIP-1381). */
export type OpenReaderDocument = (doc: { id: string; title: string }) => void;

/**
 * Shows another document in place of the one being read, in the same tab
 * (stepping to the previous or next statute section, PIP-1562).
 */
export type StepReaderDocument = (fromId: string, doc: { id: string; title: string }) => void;

export function useDocumentTabs() {
  const [openTabs, setOpenTabs] = useState<DocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  // Only this tab list's readers remember where they were (PIP-1381).
  const readerScroll = useMemo(() => createReaderScrollStore(), []);
  // The tabs as last rendered, so a step can tell whether it replaces a tab.
  const openTabsRef = useRef(openTabs);
  openTabsRef.current = openTabs;

  const openTab = useCallback((doc: DocumentTab) => {
    setOpenTabs(prev => {
      // Check if tab already exists
      const existingIndex = prev.findIndex(tab => tab.id === doc.id);
      if (existingIndex !== -1) {
        // File tab ids are derived from the storage pathname, so the signed url in
        // doc may be a freshly re-signed one even though the tab already existed.
        // Merge it in so the viewer never keeps using an expired token.
        if (doc.kind === 'file') {
          const next = [...prev];
          next[existingIndex] = doc;
          return next;
        }
        return prev;
      }
      return [...prev, doc];
    });
    // Outside the updater: an updater runs later, during render, so setting the
    // active tab inside it landed after a caller's own setActiveTab (a restored
    // chat opened on its last tab instead of the one that was active).
    setActiveTabId(doc.id);
  }, []);

  // Stepping through sections keeps one tab instead of opening one per step.
  // A document already open in another tab is switched to, not opened twice.
  const replaceTab = useCallback((fromId: string, doc: RegulationDocumentTab) => {
    // A replaced document's place is not kept: opened again, it starts at the
    // top. When the step switches to a tab already open, the one being read
    // stays open and keeps its place.
    if (!openTabsRef.current.some(tab => tab.id === doc.id)) readerScroll.forget(fromId);
    setOpenTabs(prev => {
      if (prev.some(tab => tab.id === doc.id)) return prev;
      const index = prev.findIndex(tab => tab.id === fromId);
      if (index === -1) return [...prev, doc];
      const next = [...prev];
      next[index] = doc;
      return next;
    });
    setActiveTabId(doc.id);
  }, [readerScroll]);

  /** The reader's previous/next step (PIP-1562): the section replaces the one being read. */
  const stepTab = useCallback<StepReaderDocument>(
    (fromId, { id, title }) => replaceTab(fromId, { id, title, regulationId: title }),
    [replaceTab]
  );

  const closeTab = useCallback((tabId: string) => {
    // A tab opened again later starts at the top, not where it was closed.
    readerScroll.forget(tabId);
    setOpenTabs(prev => {
      const closedIndex = prev.findIndex(tab => tab.id === tabId);
      if (closedIndex === -1) return prev;
      const newTabs = prev.filter(tab => tab.id !== tabId);

      // Reads the current active tab, not a closure copy, so several closes in a
      // row cannot leave it on a tab that is already gone. If the active tab is
      // closed, the one now at its index (or the last) becomes active.
      setActiveTabId(currentActive => {
        if (currentActive !== tabId) return currentActive;
        if (newTabs.length === 0) return null;
        return newTabs[Math.min(closedIndex, newTabs.length - 1)].id;
      });

      return newTabs;
    });
  }, [readerScroll]);

  const closeAllTabs = useCallback(() => {
    readerScroll.forgetAll();
    setOpenTabs([]);
    setActiveTabId(null);
  }, [readerScroll]);

  const setActiveTab = useCallback((tabId: string) => {
    setActiveTabId(tabId);
  }, []);

  return {
    openTabs,
    activeTabId,
    openTab,
    replaceTab,
    stepTab,
    closeTab,
    closeAllTabs,
    setActiveTab,
    readerScroll,
  };
}

import { useState, useCallback } from 'react';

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

export function useDocumentTabs() {
  const [openTabs, setOpenTabs] = useState<DocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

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

  const closeTab = useCallback((tabId: string) => {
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
  }, []);

  const closeAllTabs = useCallback(() => {
    setOpenTabs([]);
    setActiveTabId(null);
  }, []);

  const setActiveTab = useCallback((tabId: string) => {
    setActiveTabId(tabId);
  }, []);

  return {
    openTabs,
    activeTabId,
    openTab,
    closeTab,
    closeAllTabs,
    setActiveTab,
  };
}

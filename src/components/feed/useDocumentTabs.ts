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
        setActiveTabId(doc.id);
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
      setActiveTabId(doc.id);
      return [...prev, doc];
    });
  }, []);

  const closeTab = useCallback((tabId: string) => {
    setOpenTabs(prev => {
      const newTabs = prev.filter(tab => tab.id !== tabId);
      
      // If closing the active tab, switch to the previous tab or null
      if (activeTabId === tabId) {
        const closedIndex = prev.findIndex(tab => tab.id === tabId);
        if (newTabs.length > 0) {
          // Try to select the tab before the closed one, or the first tab
          const newActiveIndex = Math.min(closedIndex, newTabs.length - 1);
          setActiveTabId(newTabs[newActiveIndex >= 0 ? newActiveIndex : 0]?.id || null);
        } else {
          setActiveTabId(null);
        }
      }
      
      return newTabs;
    });
  }, [activeTabId]);

  const setActiveTab = useCallback((tabId: string) => {
    setActiveTabId(tabId);
  }, []);

  return {
    openTabs,
    activeTabId,
    openTab,
    closeTab,
    setActiveTab,
  };
}

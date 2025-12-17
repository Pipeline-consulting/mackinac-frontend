import { useState, useCallback } from 'react';

export interface DocumentTab {
  id: string;
  title: string;
  regulationId: string;
}

export function useDocumentTabs() {
  const [openTabs, setOpenTabs] = useState<DocumentTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const openTab = useCallback((doc: { id: string; title: string; regulationId: string }) => {
    setOpenTabs(prev => {
      // Check if tab already exists
      const existingTab = prev.find(tab => tab.id === doc.id);
      if (existingTab) {
        setActiveTabId(doc.id);
        return prev;
      }
      // Add new tab
      const newTab: DocumentTab = {
        id: doc.id,
        title: doc.title,
        regulationId: doc.regulationId,
      };
      setActiveTabId(doc.id);
      return [...prev, newTab];
    });
  }, []);

  const updateTab = useCallback((tabId: string, updates: Partial<Omit<DocumentTab, 'id'>>) => {
    setOpenTabs(prev => prev.map(tab => 
      tab.id === tabId ? { ...tab, ...updates } : tab
    ));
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
    updateTab,
    closeTab,
    setActiveTab,
  };
}

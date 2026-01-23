import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

export interface ViewHistoryItem {
  id: string;
  title: string;
  source: 'mac' | 'mcl';
  section_number?: string;
  department?: string;
  bureau?: string;
  chapter?: string;
  viewedAt: string;
}

interface ViewHistoryContextType {
  history: ViewHistoryItem[];
  addToHistory: (item: Omit<ViewHistoryItem, 'viewedAt'>) => void;
  clearHistory: () => void;
  removeFromHistory: (id: string) => void;
}

const STORAGE_KEY = 'document-view-history';
const MAX_ITEMS = 50;

const ViewHistoryContext = createContext<ViewHistoryContextType | undefined>(undefined);

export function ViewHistoryProvider({ children }: { children: ReactNode }) {
  const [history, setHistory] = useState<ViewHistoryItem[]>([]);

  // Load history from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      console.log('[ViewHistory] Loading from localStorage:', stored);
      if (stored) {
        const parsed = JSON.parse(stored);
        console.log('[ViewHistory] Parsed history items:', parsed.length);
        setHistory(parsed);
      }
    } catch (error) {
      console.error('Failed to load view history:', error);
    }
  }, []);

  // Add a document to view history
  const addToHistory = useCallback((item: Omit<ViewHistoryItem, 'viewedAt'>) => {
    console.log('[ViewHistory] addToHistory called with:', item);
    setHistory(prev => {
      // Remove if already exists (to move to top)
      const filtered = prev.filter(h => h.id !== item.id);
      // Add to beginning with timestamp
      const newHistory = [
        { ...item, viewedAt: new Date().toISOString() },
        ...filtered
      ].slice(0, MAX_ITEMS);
      
      console.log('[ViewHistory] New history length:', newHistory.length);
      
      // Persist to localStorage
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
        console.log('[ViewHistory] Saved to localStorage');
      } catch (error) {
        console.error('Failed to save view history:', error);
      }
      
      return newHistory;
    });
  }, []);

  // Clear all history
  const clearHistory = useCallback(() => {
    setHistory([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      console.error('Failed to clear view history:', error);
    }
  }, []);

  // Remove a single item from history
  const removeFromHistory = useCallback((id: string) => {
    setHistory(prev => {
      const filtered = prev.filter(h => h.id !== id);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
      } catch (error) {
        console.error('Failed to update view history:', error);
      }
      return filtered;
    });
  }, []);

  return (
    <ViewHistoryContext.Provider value={{ history, addToHistory, clearHistory, removeFromHistory }}>
      {children}
    </ViewHistoryContext.Provider>
  );
}

export function useViewHistory() {
  const context = useContext(ViewHistoryContext);
  if (context === undefined) {
    throw new Error('useViewHistory must be used within a ViewHistoryProvider');
  }
  return context;
}

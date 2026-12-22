import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';

export interface ViewHistoryItem {
  id: string;
  title: string;
  sourceName: string;
  sourceId?: string;
  section_number?: string;
  department?: string;
  bureau?: string;
  chapter?: string;
  /** A bill's session and the backend's repealed flag, for the "not current" marker (PIP-1641). */
  legislativeCycle?: string;
  isRepealed?: boolean;
  viewedAt: string;
}

interface ViewHistoryContextType {
  history: ViewHistoryItem[];
  addToHistory: (item: Omit<ViewHistoryItem, 'viewedAt'>) => void;
  clearHistory: () => void;
  removeFromHistory: (id: string) => void;
  mergeMetadata: (updates: Array<Partial<ViewHistoryItem> & { id: string }>) => void;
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
        // Drop legacy entries written before sourceName was tracked (old
        // schema stored a guessed 'mac' | 'mcl' shorthand instead). These
        // have no sourceName, so they'd otherwise show "Unknown" forever
        // unless the network batch-refresh happens to succeed. Dropping
        // them here is synchronous and doesn't depend on that call.
        const migrated: ViewHistoryItem[] = Array.isArray(parsed)
          ? parsed.filter((item: ViewHistoryItem) => Boolean(item?.sourceName))
          : [];
        if (migrated.length !== parsed.length) {
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          } catch (error) {
            console.error('Failed to persist migrated view history:', error);
          }
        }
        setHistory(migrated);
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

  // Correct stale/wrong fields on existing entries (e.g. from a batch
  // metadata refresh) without disturbing order or viewedAt.
  const mergeMetadata = useCallback((updates: Array<Partial<ViewHistoryItem> & { id: string }>) => {
    if (updates.length === 0) return;
    setHistory(prev => {
      const updatesById = new Map(updates.map(u => [u.id, u]));
      const next = prev.map(item => {
        const update = updatesById.get(item.id);
        if (!update) return item;
        const definedUpdate = Object.fromEntries(
          Object.entries(update).filter(([, value]) => value !== undefined && value !== null)
        );
        return { ...item, ...definedUpdate };
      });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch (error) {
        console.error('Failed to persist corrected view history:', error);
      }
      return next;
    });
  }, []);

  return (
    <ViewHistoryContext.Provider value={{ history, addToHistory, clearHistory, removeFromHistory, mergeMetadata }}>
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

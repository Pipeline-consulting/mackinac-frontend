import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface RecentConversation {
  id: string;
  title: string;
  isNew?: boolean;
  createdAt: Date;
}

interface ConversationsContextType {
  recentConversations: RecentConversation[];
  addConversation: (id: string, title: string) => void;
  clearNewFlag: (id: string) => void;
  refreshConversations: () => void;
}

const ConversationsContext = createContext<ConversationsContextType | null>(null);

export function ConversationsProvider({ children }: { children: ReactNode }) {
  const [recentConversations, setRecentConversations] = useState<RecentConversation[]>([]);

  const addConversation = useCallback((id: string, title: string) => {
    setRecentConversations(prev => {
      // Check if conversation already exists
      if (prev.some(c => c.id === id)) {
        return prev;
      }
      // Add new conversation at the beginning with isNew flag
      return [
        { id, title, isNew: true, createdAt: new Date() },
        ...prev.slice(0, 9) // Keep only last 10
      ];
    });
  }, []);

  const clearNewFlag = useCallback((id: string) => {
    setRecentConversations(prev =>
      prev.map(conv =>
        conv.id === id ? { ...conv, isNew: false } : conv
      )
    );
  }, []);

  const refreshConversations = useCallback(() => {
    // This could be used to sync with the database if needed
  }, []);

  return (
    <ConversationsContext.Provider value={{
      recentConversations,
      addConversation,
      clearNewFlag,
      refreshConversations
    }}>
      {children}
    </ConversationsContext.Provider>
  );
}

export function useConversations() {
  const context = useContext(ConversationsContext);
  if (!context) {
    throw new Error("useConversations must be used within a ConversationsProvider");
  }
  return context;
}

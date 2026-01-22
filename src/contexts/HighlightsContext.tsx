import { createContext, useContext, useState, ReactNode, useEffect } from "react";

export interface Highlight {
  id: string;
  documentId: string;
  text: string;
  note: string;
  color: 'green' | 'blue' | 'red' | 'purple' | 'yellow';
  tags: string[];
  projectId: string | null;
  createdAt: string;
  // New fields for conversation highlights
  sourceType?: 'document' | 'conversation';
  conversationId?: string;
  messageId?: string;
}

interface HighlightsContextType {
  highlights: Highlight[];
  createHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt'>) => void;
  updateHighlight: (id: string, updates: Partial<Highlight>) => void;
  deleteHighlight: (id: string) => void;
  getHighlightsForDocument: (documentId: string) => Highlight[];
  getHighlightsForProject: (projectId: string) => Highlight[];
  getAllTags: () => string[];
}

const HighlightsContext = createContext<HighlightsContextType | undefined>(undefined);

export const HighlightsProvider = ({ children }: { children: ReactNode }) => {
  const [highlights, setHighlights] = useState<Highlight[]>(() => {
    const stored = localStorage.getItem("highlights");
    return stored ? JSON.parse(stored) : [];
  });

  useEffect(() => {
    localStorage.setItem("highlights", JSON.stringify(highlights));
  }, [highlights]);

  const createHighlight = (highlight: Omit<Highlight, 'id' | 'createdAt'>) => {
    const newHighlight: Highlight = {
      ...highlight,
      id: `highlight-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setHighlights(prev => [...prev, newHighlight]);
  };

  const updateHighlight = (id: string, updates: Partial<Highlight>) => {
    setHighlights(prev => prev.map(h => 
      h.id === id ? { ...h, ...updates } : h
    ));
  };

  const deleteHighlight = (id: string) => {
    setHighlights(prev => prev.filter(h => h.id !== id));
  };

  const getHighlightsForDocument = (documentId: string): Highlight[] => {
    return highlights.filter(h => h.documentId === documentId);
  };

  const getHighlightsForProject = (projectId: string): Highlight[] => {
    return highlights.filter(h => h.projectId === projectId);
  };

  const getAllTags = (): string[] => {
    const allTags = highlights.flatMap(h => h.tags);
    return [...new Set(allTags)].sort();
  };

  return (
    <HighlightsContext.Provider value={{
      highlights,
      createHighlight,
      updateHighlight,
      deleteHighlight,
      getHighlightsForDocument,
      getHighlightsForProject,
      getAllTags,
    }}>
      {children}
    </HighlightsContext.Provider>
  );
};

export const useHighlights = () => {
  const context = useContext(HighlightsContext);
  if (context === undefined) {
    throw new Error("useHighlights must be used within a HighlightsProvider");
  }
  return context;
};

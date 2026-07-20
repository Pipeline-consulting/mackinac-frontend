import {
  createContext,
  useContext,
  useState,
  ReactNode,
  useEffect,
  useCallback,
  useMemo,
  startTransition,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "./AuthContext";
import { toast } from "sonner";
import { mergeById } from "@/utils/mergeById";

export interface Highlight {
  id: string;
  documentId: string;
  text: string;
  note: string;
  color: 'green' | 'blue' | 'red' | 'purple' | 'yellow';
  tags: string[];
  projectId: string | null;
  createdAt: string;
  // Fields for conversation highlights
  sourceType: 'document' | 'conversation';
  conversationId?: string;
  messageId?: string;
}

interface HighlightsContextType {
  highlights: Highlight[];
  isLoading: boolean;
  createHighlight: (highlight: Omit<Highlight, 'id' | 'createdAt' | 'sourceType'> & { sourceType?: 'document' | 'conversation' }) => Promise<void>;
  updateHighlight: (id: string, updates: Partial<Highlight>) => Promise<void>;
  deleteHighlight: (id: string) => Promise<void>;
  getHighlightsForDocument: (documentId: string) => Highlight[];
  getHighlightsForConversation: (conversationId: string) => Highlight[];
  getHighlightsForProject: (projectId: string) => Highlight[];
  getAllTags: () => string[];
  refreshHighlights: () => Promise<void>;
  syncHighlightsForProject: (projectId: string) => Promise<void>;
}

const HighlightsContext = createContext<HighlightsContextType | undefined>(undefined);

// Helper to convert DB row to Highlight interface
const dbRowToHighlight = (row: any): Highlight => ({
  id: row.id,
  documentId: row.document_id || `conversation:${row.conversation_id}`,
  text: row.text,
  note: row.note || '',
  color: row.color,
  tags: row.tags || [],
  projectId: row.project_id,
  createdAt: row.created_at,
  sourceType: row.source_type,
  conversationId: row.conversation_id,
  messageId: row.message_id,
});

export const HighlightsProvider = ({ children }: { children: ReactNode }) => {
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { user, isAuthenticated } = useAuth();

  // Fetch highlights from Supabase
  const fetchHighlights = useCallback(async () => {
    if (!isAuthenticated || !user) {
      setHighlights([]);
      setIsLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('highlights')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setHighlights((data || []).map(dbRowToHighlight));
    } catch (error) {
      console.error('Error fetching highlights:', error);
      toast.error('Failed to load highlights');
    } finally {
      setIsLoading(false);
    }
  }, [isAuthenticated, user]);

  // Migrate localStorage highlights to Supabase (one-time)
  const migrateLocalStorageHighlights = useCallback(async () => {
    if (!user) return;

    const stored = localStorage.getItem("highlights");
    if (!stored) return;

    try {
      const localHighlights = JSON.parse(stored) as Highlight[];
      if (localHighlights.length === 0) {
        localStorage.removeItem("highlights");
        return;
      }

      // Convert to DB format and insert
      const dbRecords = localHighlights.map(h => {
        const isConversation = h.sourceType === 'conversation' || h.documentId?.startsWith('conversation:');
        return {
          user_id: user.id,
          text: h.text,
          note: h.note || '',
          color: h.color,
          tags: h.tags || [],
          source_type: (isConversation ? 'conversation' : 'document') as 'conversation' | 'document',
          document_id: isConversation ? null : h.documentId,
          conversation_id: isConversation ? (h.conversationId || h.documentId?.replace('conversation:', '')) : null,
          message_id: h.messageId || null,
          project_id: h.projectId || null,
        };
      });

      const { error } = await supabase
        .from('highlights')
        .insert(dbRecords);

      if (error) throw error;

      // Clear localStorage after successful migration
      localStorage.removeItem("highlights");
      toast.success(`Migrated ${localHighlights.length} highlight(s) to the cloud`);
      
      // Refresh to get the new highlights
      await fetchHighlights();
    } catch (error) {
      console.error('Error migrating highlights:', error);
      // Don't remove localStorage on error - user can try again
    }
  }, [user, fetchHighlights]);

  // Load highlights when auth state changes
  useEffect(() => {
    if (isAuthenticated && user) {
      fetchHighlights().then(() => {
        migrateLocalStorageHighlights();
      });
    } else {
      setHighlights([]);
      setIsLoading(false);
    }
  }, [isAuthenticated, user, fetchHighlights, migrateLocalStorageHighlights]);

  const createHighlight = useCallback(async (highlight: Omit<Highlight, 'id' | 'createdAt' | 'sourceType'> & { sourceType?: 'document' | 'conversation' }) => {
    if (!user) {
      toast.error('You must be logged in to create highlights');
      return;
    }

    const isConversation = highlight.sourceType === 'conversation' || highlight.documentId?.startsWith('conversation:');
    
    const dbRecord = {
      user_id: user.id,
      text: highlight.text,
      note: highlight.note || '',
      color: highlight.color,
      tags: highlight.tags || [],
      source_type: isConversation ? 'conversation' as const : 'document' as const,
      document_id: isConversation ? null : highlight.documentId,
      conversation_id: isConversation ? (highlight.conversationId || highlight.documentId?.replace('conversation:', '')) : null,
      message_id: highlight.messageId || null,
      project_id: highlight.projectId || null,
    };

    try {
      const { data, error } = await supabase
        .from('highlights')
        .insert(dbRecord)
        .select()
        .single();

      if (error) throw error;

      startTransition(() => {
        setHighlights((prev) => [dbRowToHighlight(data), ...prev]);
      });
      toast.success('Highlight saved');
    } catch (error) {
      console.error('Error creating highlight:', error);
      toast.error('Failed to save highlight');
    }
  }, [user]);

  const updateHighlight = useCallback(async (id: string, updates: Partial<Highlight>) => {
    if (!user) return;

    // Convert to DB format
    const dbUpdates: Record<string, any> = {};
    if (updates.text !== undefined) dbUpdates.text = updates.text;
    if (updates.note !== undefined) dbUpdates.note = updates.note;
    if (updates.color !== undefined) dbUpdates.color = updates.color;
    if (updates.tags !== undefined) dbUpdates.tags = updates.tags;
    if (updates.projectId !== undefined) dbUpdates.project_id = updates.projectId;

    try {
      const { error } = await supabase
        .from('highlights')
        .update(dbUpdates)
        .eq('id', id);

      if (error) throw error;

      startTransition(() => {
        setHighlights((prev) =>
          prev.map((h) => (h.id === id ? { ...h, ...updates } : h))
        );
      });
      toast.success('Highlight updated');
    } catch (error) {
      console.error('Error updating highlight:', error);
      toast.error('Failed to update highlight');
    }
  }, [user]);

  const deleteHighlight = useCallback(async (id: string) => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('highlights')
        .delete()
        .eq('id', id);

      if (error) throw error;

      startTransition(() => {
        setHighlights((prev) => prev.filter((h) => h.id !== id));
      });
      toast.success('Highlight deleted');
    } catch (error) {
      console.error('Error deleting highlight:', error);
      toast.error('Failed to delete highlight');
    }
  }, [user]);

  const getHighlightsForDocument = useCallback(
    (documentId: string): Highlight[] => highlights.filter((h) => h.documentId === documentId),
    [highlights]
  );

  const getHighlightsForConversation = useCallback(
    (conversationId: string): Highlight[] =>
      highlights.filter(
        (h) => h.sourceType === "conversation" && h.conversationId === conversationId
      ),
    [highlights]
  );

  const getHighlightsForProject = useCallback(
    (projectId: string): Highlight[] => highlights.filter((h) => h.projectId === projectId),
    [highlights]
  );

  const getAllTags = useCallback((): string[] => {
    const allTags = highlights.flatMap((h) => h.tags);
    return [...new Set(allTags)].sort();
  }, [highlights]);

  const refreshHighlights = useCallback(async () => {
    await fetchHighlights();
  }, [fetchHighlights]);

  // Re-fetches just one project's highlights and merges any rows not already
  // in state, so highlights saved elsewhere show up without a page reload.
  const syncHighlightsForProject = useCallback(async (projectId: string) => {
    if (!user) return;

    try {
      const { data, error } = await supabase
        .from('highlights')
        .select('*')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const incoming = (data || []).map(dbRowToHighlight);
      setHighlights(prev => mergeById(prev, incoming));
    } catch (error) {
      console.error('Error syncing highlights:', error);
    }
  }, [user]);

  const contextValue = useMemo(
    () => ({
      highlights,
      isLoading,
      createHighlight,
      updateHighlight,
      deleteHighlight,
      getHighlightsForDocument,
      getHighlightsForConversation,
      getHighlightsForProject,
      getAllTags,
      refreshHighlights,
      syncHighlightsForProject,
    }),
    [
      highlights,
      isLoading,
      createHighlight,
      updateHighlight,
      deleteHighlight,
      getHighlightsForDocument,
      getHighlightsForConversation,
      getHighlightsForProject,
      getAllTags,
      refreshHighlights,
      syncHighlightsForProject,
    ]
  );

  return (
    <HighlightsContext.Provider value={contextValue}>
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

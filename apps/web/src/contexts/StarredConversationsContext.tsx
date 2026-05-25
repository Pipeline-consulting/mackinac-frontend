import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './AuthContext';

interface StarredConversation {
  external_conversation_id: string;
  title: string;
}

interface StarredConversationsContextType {
  starredConversations: StarredConversation[];
  newlyStarredId: string | null;
  toggleStar: (conversationId: string, title: string) => Promise<void>;
  isStarred: (conversationId: string) => boolean;
  refreshStarred: () => Promise<void>;
}

const StarredConversationsContext = createContext<StarredConversationsContextType | null>(null);

export function StarredConversationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [starredConversations, setStarredConversations] = useState<StarredConversation[]>([]);
  const [newlyStarredId, setNewlyStarredId] = useState<string | null>(null);

  const fetchStarredConversations = useCallback(async () => {
    if (!user?.id) return;
    
    const { data, error } = await supabase
      .from('agent_conversations')
      .select('external_conversation_id, title')
      .eq('user_id', user.id)
      .eq('pinned', true)
      .order('updated_at', { ascending: false });
    
    if (!error && data) {
      setStarredConversations(data.filter(c => c.external_conversation_id));
    }
  }, [user?.id]);

  useEffect(() => {
    fetchStarredConversations();
  }, [fetchStarredConversations]);

  const toggleStar = useCallback(async (conversationId: string, title: string) => {
    if (!user?.id) return;

    const isCurrentlyStarred = starredConversations.some(
      c => c.external_conversation_id === conversationId
    );
    const newPinnedState = !isCurrentlyStarred;

    // Optimistically update UI
    if (newPinnedState) {
      // Add to beginning of list and trigger animation
      setNewlyStarredId(conversationId);
      setStarredConversations(prev => [
        { external_conversation_id: conversationId, title: title || 'Untitled' },
        ...prev
      ]);
      
      // Clear animation flag after animation completes
      setTimeout(() => setNewlyStarredId(null), 600);
    } else {
      // Remove from list
      setStarredConversations(prev => 
        prev.filter(c => c.external_conversation_id !== conversationId)
      );
    }

    try {
      const conversation_url = `/chat?conversation=${conversationId}`;
      const { error } = await supabase
        .from('agent_conversations')
        .upsert({
          user_id: user.id,
          external_conversation_id: conversationId,
          conversation_url: conversation_url,
          pinned: newPinnedState,
          title: title || 'Untitled Conversation',
        }, {
          onConflict: 'user_id,external_conversation_id'
        });
      
      if (error) throw error;
    } catch (error) {
      console.error('Error updating star status:', error);
      // Revert on error
      await fetchStarredConversations();
    }
  }, [user?.id, starredConversations, fetchStarredConversations]);

  const isStarred = useCallback((conversationId: string) => {
    return starredConversations.some(c => c.external_conversation_id === conversationId);
  }, [starredConversations]);

  return (
    <StarredConversationsContext.Provider value={{
      starredConversations,
      newlyStarredId,
      toggleStar,
      isStarred,
      refreshStarred: fetchStarredConversations
    }}>
      {children}
    </StarredConversationsContext.Provider>
  );
}

export function useStarredConversations() {
  const context = useContext(StarredConversationsContext);
  if (!context) {
    throw new Error('useStarredConversations must be used within a StarredConversationsProvider');
  }
  return context;
}

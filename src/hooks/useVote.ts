import { useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export function useVote() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ ideaId, voteType }: { ideaId: string; voteType: 1 | -1 | null }) => {
      if (!user?.id) throw new Error('Must be logged in to vote');

      // Check if user already has a vote
      const { data: existingVote } = await supabase
        .from('idea_votes')
        .select('*')
        .eq('idea_id', ideaId)
        .eq('user_id', user.id)
        .single();

      if (voteType === null) {
        // Remove vote
        if (existingVote) {
          const { error } = await supabase
            .from('idea_votes')
            .delete()
            .eq('id', existingVote.id);
          if (error) throw error;
        }
      } else if (existingVote) {
        // Update existing vote
        const { error } = await supabase
          .from('idea_votes')
          .update({ vote_type: voteType })
          .eq('id', existingVote.id);
        if (error) throw error;
      } else {
        // Create new vote
        const { error } = await supabase
          .from('idea_votes')
          .insert({
            idea_id: ideaId,
            user_id: user.id,
            vote_type: voteType,
          });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

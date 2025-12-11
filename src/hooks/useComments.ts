import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface Comment {
  id: string;
  idea_id: string;
  user_id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  updated_at: string;
  author_name: string | null;
  author_avatar: string | null;
}

export function useComments(ideaId: string) {
  return useQuery({
    queryKey: ['comments', ideaId],
    queryFn: async () => {
      const { data: comments, error } = await supabase
        .from('idea_comments')
        .select('*')
        .eq('idea_id', ideaId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      // Fetch author profiles
      const userIds = [...new Set(comments?.map(c => c.user_id) || [])];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', userIds);

      const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

      const enrichedComments: Comment[] = (comments || []).map(comment => {
        const author = profileMap.get(comment.user_id);
        return {
          ...comment,
          author_name: author?.name || null,
          author_avatar: author?.avatar_url || null,
        };
      });

      return enrichedComments;
    },
    enabled: !!ideaId,
  });
}

export function useCreateComment() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ ideaId, content, parentId }: { 
      ideaId: string; 
      content: string; 
      parentId?: string;
    }) => {
      const { data, error } = await supabase
        .from('idea_comments')
        .insert({
          idea_id: ideaId,
          user_id: user!.id,
          content,
          parent_id: parentId || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['comments', variables.ideaId] });
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

export function useUpdateComment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, content, ideaId }: { id: string; content: string; ideaId: string }) => {
      const { data, error } = await supabase
        .from('idea_comments')
        .update({ content })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['comments', variables.ideaId] });
    },
  });
}

export function useDeleteComment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ideaId }: { id: string; ideaId: string }) => {
      const { error } = await supabase
        .from('idea_comments')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['comments', variables.ideaId] });
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

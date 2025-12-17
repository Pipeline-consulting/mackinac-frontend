import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface Idea {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  type: 'bug' | 'idea';
  screenshot_url: string | null;
  problem_statement: string | null;
  desired_outcome: string | null;
  status: 'new' | 'under_review' | 'planned' | 'in_progress' | 'completed' | 'declined';
  created_at: string;
  updated_at: string;
  vote_count: number;
  user_vote: number | null;
  comment_count: number;
  author_name: string | null;
  author_avatar: string | null;
}

export type FilterType = 'all' | 'my_ideas' | 'top_voted';
export type SortType = 'newest' | 'oldest' | 'most_voted';

export function useIdeas(filter: FilterType = 'all', sort: SortType = 'newest', search: string = '') {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['ideas', filter, sort, search, user?.id],
    queryFn: async () => {
      // Fetch ideas
      let query = supabase
        .from('ideas')
        .select('*');

      if (filter === 'my_ideas' && user?.id) {
        query = query.eq('user_id', user.id);
      }

      const { data: ideas, error } = await query;
      if (error) throw error;

      // Fetch votes
      const { data: votes } = await supabase
        .from('idea_votes')
        .select('*');

      // Fetch comments count
      const { data: comments } = await supabase
        .from('idea_comments')
        .select('idea_id');

      // Fetch author profiles
      const userIds = [...new Set(ideas?.map(i => i.user_id) || [])];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, name, avatar_url')
        .in('id', userIds);

      const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

      // Combine data
      let enrichedIdeas: Idea[] = (ideas || []).map(idea => {
        const ideaVotes = votes?.filter(v => v.idea_id === idea.id) || [];
        const voteCount = ideaVotes.reduce((acc, v) => acc + v.vote_type, 0);
        const userVote = user?.id ? ideaVotes.find(v => v.user_id === user.id)?.vote_type || null : null;
        const commentCount = comments?.filter(c => c.idea_id === idea.id).length || 0;
        const author = profileMap.get(idea.user_id);

        return {
          ...idea,
          type: (idea.type as 'bug' | 'idea') || 'idea',
          vote_count: voteCount,
          user_vote: userVote,
          comment_count: commentCount,
          author_name: author?.name || null,
          author_avatar: author?.avatar_url || null,
        };
      });

      // Filter by search
      if (search.trim()) {
        const searchLower = search.toLowerCase();
        enrichedIdeas = enrichedIdeas.filter(idea =>
          idea.title.toLowerCase().includes(searchLower) ||
          (idea.description?.toLowerCase().includes(searchLower) ?? false) ||
          (idea.problem_statement?.toLowerCase().includes(searchLower) ?? false) ||
          (idea.desired_outcome?.toLowerCase().includes(searchLower) ?? false)
        );
      }

      // Filter for top voted (must have at least 1 vote)
      if (filter === 'top_voted') {
        enrichedIdeas = enrichedIdeas.filter(idea => idea.vote_count >= 1);
      }

      // Sort
      if (sort === 'newest') {
        enrichedIdeas.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else if (sort === 'oldest') {
        enrichedIdeas.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      } else if (sort === 'most_voted' || filter === 'top_voted') {
        enrichedIdeas.sort((a, b) => b.vote_count - a.vote_count);
      }

      return enrichedIdeas;
    },
    enabled: true,
  });
}

export interface CreateIdeaInput {
  type: 'bug' | 'idea';
  title: string;
  description?: string;
  screenshot_url?: string;
  problem_statement?: string;
  desired_outcome?: string;
}

export function useCreateIdea() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateIdeaInput) => {
      const { data, error } = await supabase
        .from('ideas')
        .insert({
          user_id: user!.id,
          type: input.type,
          title: input.title,
          description: input.description || null,
          screenshot_url: input.screenshot_url || null,
          problem_statement: input.problem_statement || null,
          desired_outcome: input.desired_outcome || null,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

export function useUpdateIdea() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, title, description, status }: { 
      id: string; 
      title?: string; 
      description?: string; 
      status?: Idea['status'];
    }) => {
      const updates: Record<string, unknown> = {};
      if (title !== undefined) updates.title = title;
      if (description !== undefined) updates.description = description;
      if (status !== undefined) updates.status = status;

      const { data, error } = await supabase
        .from('ideas')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

export function useDeleteIdea() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('ideas')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ideas'] });
    },
  });
}

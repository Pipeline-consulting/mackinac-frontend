import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import type { IdeaStatus } from '@/constants/ideaStatus';
import { ideaType, type IdeaType, type KudosArea } from '@/constants/ideaType';
import type { TablesInsert } from '@/integrations/supabase/types';

export type { IdeaStatus, IdeaType };

export interface Idea {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  status: IdeaStatus;
  /** idea, bug or kudos (PIP-394); anything unknown reads as an idea. */
  type: IdeaType;
  /** The part of the app a kudos is about (see KUDOS_AREAS), or null. */
  area: string | null;
  created_at: string;
  updated_at: string;
  vote_count: number;
  user_vote: number | null;
  comment_count: number;
  author_name: string | null;
  author_avatar: string | null;
}

export type FilterType = 'all' | 'kudos' | 'my_ideas';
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
      if (filter === 'kudos') {
        query = query.eq('type', 'kudos');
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
          type: ideaType(idea.type),
          // `area` comes from migration 20261109220000; the generated types
          // gain it once they are regenerated after it is applied.
          area: (idea as { area?: string | null }).area ?? null,
          vote_count: voteCount,
          user_vote: userVote,
          comment_count: commentCount,
          author_name: author?.name || null,
          author_avatar: author?.avatar_url || null,
        };
      });

      // Filter by search
      if (search.trim()) {
        const searchLower = search.trim().toLowerCase();
        enrichedIdeas = enrichedIdeas.filter(idea =>
          idea.title.toLowerCase().includes(searchLower) ||
          (idea.description?.toLowerCase().includes(searchLower) ?? false)
        );
      }

      // Sort
      if (sort === 'newest') {
        enrichedIdeas.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      } else if (sort === 'oldest') {
        enrichedIdeas.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
      } else if (sort === 'most_voted') {
        enrichedIdeas.sort((a, b) => b.vote_count - a.vote_count);
      }

      return enrichedIdeas;
    },
    // Without a user id the user_id filter above is skipped, so My Feedback would
    // list everyone's items. Wait for the id (it is in the query key).
    enabled: filter !== 'my_ideas' || Boolean(user?.id),
  });
}

export function useCreateIdea() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ 
      title, 
      description,
      type = 'idea',
      area = null,
      problemStatement,
      desiredOutcome,
      screenshotUrl,
    }: { 
      title: string; 
      description?: string;
      type?: IdeaType;
      area?: KudosArea | null;
      problemStatement?: string | null;
      desiredOutcome?: string | null;
      screenshotUrl?: string | null;
    }) => {
      const row: TablesInsert<'ideas'> = {
        user_id: user!.id,
        title,
        description: description || null,
        type,
        problem_statement: problemStatement || null,
        desired_outcome: desiredOutcome || null,
        screenshot_url: screenshotUrl || null,
      };
      // Only a kudos sends `area`, so ideas and bugs keep working on a
      // database without the column (migration 20261109220000). The cast
      // goes once the generated types include it.
      const payload = type === 'kudos' ? ({ ...row, area } as TablesInsert<'ideas'>) : row;
      const { data, error } = await supabase
        .from('ideas')
        .insert(payload)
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
  type UpdateIdeaInput = {
    id: string;
    title?: string;
    description?: string;
    status?: Idea['status'];
  };

  return useMutation({
    mutationFn: async ({ id, title, description, status }: UpdateIdeaInput) => {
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
    onMutate: async (updates: UpdateIdeaInput) => {
      await queryClient.cancelQueries({ queryKey: ['ideas'] });

      const previousIdeas = queryClient.getQueriesData<Idea[]>({
        queryKey: ['ideas'],
      });

      queryClient.setQueriesData<Idea[]>(
        { queryKey: ['ideas'] },
        (currentIdeas) => {
          if (!currentIdeas) return currentIdeas;

          return currentIdeas.map((idea) => {
            if (idea.id !== updates.id) return idea;

            return {
              ...idea,
              ...(updates.title !== undefined ? { title: updates.title } : {}),
              ...(updates.description !== undefined ? { description: updates.description } : {}),
              ...(updates.status !== undefined ? { status: updates.status } : {}),
              updated_at: new Date().toISOString(),
            };
          });
        }
      );

      return { previousIdeas };
    },
    onError: (_error, _updates, context) => {
      context?.previousIdeas.forEach(([queryKey, ideas]) => {
        queryClient.setQueryData(queryKey, ideas);
      });
    },
    onSettled: () => {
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

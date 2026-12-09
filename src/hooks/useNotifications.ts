import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';

export interface Notification {
  id: string;
  user_id: string;
  type: 'idea_comment' | 'task_completed' | 'project_shared';
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function useNotifications() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) throw error;
      return (data ?? []) as Notification[];
    },
    enabled: !!user?.id,
  });
}

export function useHasActiveTaskRuns() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['active-task-runs', user?.id],
    queryFn: async () => {
      const { count, error } = await supabase
        .from('task_runs')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user!.id)
        .in('status', ['queued', 'running']);

      if (error) throw error;
      return (count ?? 0) > 0;
    },
    enabled: !!user?.id,
    refetchInterval: 15_000,
  });
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', user!.id)
        .eq('read', false);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications', user?.id] });
    },
  });
}

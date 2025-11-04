import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

export interface Profile {
  id: string;
  created_at: string;
  updated_at: string;
  name: string;
  email: string;
  role: string;
  avatar_url?: string;
}

export function useProfile(userId: string | undefined) {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      if (!userId) return null;

      console.log('[useProfile] Fetching profile for user:', userId);

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (error) {
        console.error('[useProfile] Error fetching profile:', error);
        throw error;
      }

      console.log('[useProfile] Profile fetched:', JSON.stringify(data, null, 2));
      return data as Profile;
    },
    enabled: !!userId,
    staleTime: 30 * 60 * 1000, // 30 minutes - profiles don't change often
    gcTime: 60 * 60 * 1000, // 1 hour
    retry: 1,
  });
}

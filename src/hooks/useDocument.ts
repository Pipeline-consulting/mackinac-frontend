import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useDocument(docId: string | undefined) {
  return useQuery({
    queryKey: ['document', docId],
    queryFn: async () => {
      if (!docId) return null;

      console.log('[useDocument] Fetching document for ID:', docId);
      const data = await api.getDocument(docId);
      console.log('[useDocument] Document fetched:', JSON.stringify(data, null, 2));
      return data;
    },
    enabled: !!docId,
    staleTime: 30 * 60 * 1000, // 30 minutes - documents don't change often
    gcTime: 60 * 60 * 1000, // 1 hour
    retry: 1,
  });
}

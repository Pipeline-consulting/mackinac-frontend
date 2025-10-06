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
    staleTime: 10 * 60 * 1000, // 10 minutes - documents don't change often
    cacheTime: 15 * 60 * 1000, // 15 minutes
    retry: 1,
  });
}

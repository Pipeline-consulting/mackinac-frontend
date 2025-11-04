import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function useSummary(docId: string | undefined, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['summary', docId],
    queryFn: async () => {
      if (!docId) return null;

      console.log('[useSummary] Fetching summary for doc ID:', docId);
      const data = await api.getDocumentSummaryByDocId(docId);
      console.log('[useSummary] Summary fetched:', JSON.stringify(data, null, 2));
      return data;
    },
    enabled: options?.enabled ?? false, // Default to false (manual generation)
    staleTime: 30 * 60 * 1000, // 30 minutes - summaries don't change often
    gcTime: 60 * 60 * 1000, // 1 hour
    retry: 1,
  });
}

export function useRegenerateSummary() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (docId: string) => {
      console.log('[useRegenerateSummary] Regenerating summary for doc ID:', docId);
      const data = await api.getDocumentSummaryByDocId(docId);
      console.log('[useRegenerateSummary] Summary regenerated:', JSON.stringify(data, null, 2));
      return data;
    },
    onSuccess: (data, docId) => {
      // Invalidate and update the summary cache
      queryClient.setQueryData(['summary', docId], data);
      console.log('[useRegenerateSummary] Summary cache updated for:', docId);
    },
  });
}

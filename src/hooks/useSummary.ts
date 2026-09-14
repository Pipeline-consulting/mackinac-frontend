import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api, DocumentSummaryUnavailableError } from '@/lib/api';
import type { DocumentSummaryResponse } from '@/lib/api';

export function summaryErrorMessage(error: unknown): string {
  if (error instanceof DocumentSummaryUnavailableError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Failed to generate summary.';
}

export function useSummary(docId: string | undefined, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ['summary', docId],
    queryFn: async (): Promise<DocumentSummaryResponse | null> => {
      if (!docId) return null;
      return api.getDocumentSummaryByDocId(docId, false);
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
      return api.getDocumentSummaryByDocId(docId, true);
    },
    onSuccess: (data, docId) => {
      queryClient.setQueryData(['summary', docId], data);
    },
  });
}

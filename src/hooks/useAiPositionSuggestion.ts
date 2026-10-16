import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  getAiPositionSuggestion,
  generateAiPositionSuggestion,
  type AiPositionSuggestionResponse,
} from "@/lib/api";

export const suggestionKey = (billId: string) => ["bills", "ai-suggestion", billId];

/** Load the stored AI position suggestion for a bill (null = none yet). */
export function useAiPositionSuggestion(billId: string | undefined) {
  return useQuery<AiPositionSuggestionResponse | null>({
    queryKey: suggestionKey(billId ?? ""),
    queryFn: () => getAiPositionSuggestion(billId!),
    enabled: !!billId,
    staleTime: 5 * 60 * 1000,
  });
}

/** Generate (or regenerate with force) an AI position suggestion. */
export function useGenerateAiPositionSuggestion() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ billId, force }: { billId: string; force?: boolean }) =>
      generateAiPositionSuggestion(billId, { force }),
    onSuccess: (result, { billId }) => {
      queryClient.setQueryData(suggestionKey(billId), result);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to generate AI position suggestion");
    },
  });
}

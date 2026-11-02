import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ASSIGNMENTS_QUERY_KEY } from "@/hooks/useExpertAssignments";
import {
  getAiPositionSuggestion,
  generateAiPositionSuggestion,
  type AiPositionSuggestionResponse,
} from "@/lib/api";
import { regenerateFailureMessage } from "@/utils/aiGenerated";

export const suggestionKey = (billId: string) => ["bills", "ai-suggestion", billId];

const GENERATE_SUGGESTION_KEY = ["bills", "ai-suggestion", "generate"];

type GenerateSuggestionInput = {
  billId: string;
  force?: boolean;
  /** "HB 4001", so a failure that ends on another bill says which bill. */
  billLabel?: string;
};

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
    mutationKey: GENERATE_SUGGESTION_KEY,
    mutationFn: ({ billId, force }: GenerateSuggestionInput) =>
      generateAiPositionSuggestion(billId, { force }),
    onSuccess: async (result, { billId }) => {
      // A read started before the new row was saved would put the old one back.
      await queryClient.cancelQueries({ queryKey: suggestionKey(billId) });
      queryClient.setQueryData(suggestionKey(billId), result);
      // My Bills reads the stored suggestion on its own; do not wait for its next poll.
      void queryClient.invalidateQueries({ queryKey: ASSIGNMENTS_QUERY_KEY });
    },
    // A failed run never touches the cache, so the earlier suggestion stays.
    onError: (error: Error, { force, billLabel }) => {
      toast.error(
        force
          ? regenerateFailureMessage("suggestion", error, billLabel)
          : error.message || "Failed to generate AI position suggestion"
      );
    },
  });
}

/**
 * Whether a Generate or Regenerate is running for this bill. Read from the
 * shared mutation cache, so it holds per bill when several run at once and
 * when the card is mounted again (another bill, or an expert assigned).
 */
export function useIsGeneratingSuggestion(billId: string | undefined): boolean {
  const running = useMutationState({
    filters: { mutationKey: GENERATE_SUGGESTION_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as GenerateSuggestionInput | undefined)?.billId,
  });
  return !!billId && running.includes(billId);
}

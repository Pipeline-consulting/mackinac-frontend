import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BillSummaryUnavailableError,
  generateBillSummary,
  type BillSummaryResponse,
} from "@/lib/api";
import { regenerateFailureMessage } from "@/utils/aiGenerated";

const summaryKey = (billId: string) => ["bills", "generated-summary", billId];

const REGENERATE_SUMMARY_KEY = ["bills", "generated-summary", "regenerate"];

type RegenerateSummaryInput = {
  billId: string;
  /** "HB 4001", so a failure that ends on another bill says which bill. */
  billLabel?: string;
};

/** Generate-or-cache the plain-English bill summary (Summary tab). */
export function useBillSummary(billId: string | undefined, enabled = true) {
  return useQuery<BillSummaryResponse>({
    queryKey: summaryKey(billId ?? ""),
    queryFn: () => generateBillSummary(billId!),
    enabled: !!billId && enabled,
    staleTime: 5 * 60 * 1000,
    retry: (failureCount, error) => {
      if (error instanceof BillSummaryUnavailableError) return false;
      return failureCount < 1;
    },
  });
}

/** Force-regenerate a bill summary (ignores the content-hash cache). */
export function useRegenerateBillSummary() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: REGENERATE_SUMMARY_KEY,
    mutationFn: ({ billId }: RegenerateSummaryInput) => generateBillSummary(billId, { force: true }),
    onSuccess: async (result, { billId }) => {
      // A cached read started before the new row was saved would put the old one back.
      await queryClient.cancelQueries({ queryKey: summaryKey(billId) });
      queryClient.setQueryData(summaryKey(billId), result);
    },
    // A failed run never touches the cache, so the earlier summary stays.
    onError: (error: Error, { billLabel }) => {
      toast.error(regenerateFailureMessage("summary", error, billLabel));
    },
  });
}

/** Whether a summary Regenerate is running for this bill (shared cache, per bill). */
export function useIsRegeneratingSummary(billId: string | undefined): boolean {
  const running = useMutationState({
    filters: { mutationKey: REGENERATE_SUMMARY_KEY, status: "pending" },
    select: (mutation) => (mutation.state.variables as RegenerateSummaryInput | undefined)?.billId,
  });
  return !!billId && running.includes(billId);
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BillSummaryUnavailableError,
  generateBillSummary,
  type BillSummaryResponse,
} from "@/lib/api";

const summaryKey = (billId: string) => ["bills", "generated-summary", billId];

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
    mutationFn: (billId: string) => generateBillSummary(billId, { force: true }),
    onSuccess: (result, billId) => {
      queryClient.setQueryData(summaryKey(billId), result);
    },
  });
}

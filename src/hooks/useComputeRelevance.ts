import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  computeBillRelevance,
  type BillRelevanceResponse,
} from "@/lib/api";
import type { BillDetailData } from "@/hooks/useBillDetail";
import type { FeedBill } from "@/data/bills";

interface FeedInfiniteData {
  pages: Array<{
    bills: FeedBill[];
    totalCount: number;
    page: number;
    pageSize: number;
  }>;
  pageParams: unknown[];
}

function patchFeedBill(
  billId: string,
  result: BillRelevanceResponse
): (current: FeedInfiniteData | undefined) => FeedInfiniteData | undefined {
  return (current) => {
    if (!current?.pages) return current;
    return {
      ...current,
      pages: current.pages.map((page) => ({
        ...page,
        bills: page.bills.map((bill) =>
          bill.id === billId
            ? {
                ...bill,
                relevanceScore: result.score,
                relevanceExcluded: Boolean(result.is_excluded),
                relevanceExclusionTopics: result.exclusion_topics ?? [],
                relevanceDataCompleteness: result.data_completeness,
                relevanceComputedAt: result.computed_at,
                relevanceAlgoVersion: result.algo_version,
              }
            : bill
        ),
      })),
    };
  };
}

function patchDetailBill(
  billId: string,
  result: BillRelevanceResponse
): (current: BillDetailData | undefined) => BillDetailData | undefined {
  return (current) => {
    if (!current || current.bill.id !== billId) return current;
    return {
      ...current,
      bill: {
        ...current.bill,
        relevanceScore: result.score,
        relevanceExcluded: Boolean(result.is_excluded),
        relevanceExclusionTopics: result.exclusion_topics ?? [],
        relevanceDataCompleteness: result.data_completeness,
        relevanceComputedAt: result.computed_at,
        relevanceAlgoVersion: result.algo_version,
      },
    };
  };
}

export function useComputeRelevance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (billId: string) => computeBillRelevance(billId),
    onSuccess: (result, billId) => {
      queryClient.setQueriesData<FeedInfiniteData>(
        { queryKey: ["bills", "feed"] },
        patchFeedBill(billId, result)
      );
      queryClient.setQueryData<BillDetailData>(
        ["bills", "detail", billId],
        patchDetailBill(billId, result)
      );
      // The in-place patch above updates the card's score but not its position
      // in a relevance-sorted list (and staleTime would keep serving the stale
      // order). Invalidate so any feed view refetches with the new score.
      queryClient.invalidateQueries({ queryKey: ["bills", "feed"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to compute relevance");
    },
  });
}

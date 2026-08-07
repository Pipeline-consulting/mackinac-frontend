import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  computeBillRelevance,
  type BillRelevanceResponse,
} from "@/lib/api";
import type { BillDetailData } from "@/hooks/useBillDetail";
import type { FeedBill } from "@/data/bills";

interface FeedQueryData {
  bills: FeedBill[];
  totalCount: number;
  page: number;
  pageSize: number;
}

function patchFeedBill(
  billId: string,
  result: BillRelevanceResponse
): (current: FeedQueryData | undefined) => FeedQueryData | undefined {
  return (current) => {
    if (!current?.bills) return current;
    return {
      ...current,
      bills: current.bills.map((bill) =>
        bill.id === billId
          ? {
              ...bill,
              relevanceScore: result.score,
              relevanceDataCompleteness: result.data_completeness,
              relevanceComputedAt: result.computed_at,
            }
          : bill
      ),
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
        relevanceDataCompleteness: result.data_completeness,
        relevanceComputedAt: result.computed_at,
      },
    };
  };
}

export function useComputeRelevance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (billId: string) => computeBillRelevance(billId),
    onSuccess: (result, billId) => {
      queryClient.setQueriesData<FeedQueryData>(
        { queryKey: ["bills", "feed"] },
        patchFeedBill(billId, result)
      );
      queryClient.setQueryData<BillDetailData>(
        ["bills", "detail", billId],
        patchDetailBill(billId, result)
      );
      void queryClient.invalidateQueries({ queryKey: ["bills"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to compute relevance");
    },
  });
}

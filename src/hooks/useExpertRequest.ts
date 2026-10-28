import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  EXPERT_REQUEST_LIST_SELECT,
  type DbBillExpertRequest,
  type FeedBill,
} from "@/data/bills";
import type { BillDetailData } from "@/hooks/useBillDetail";
import { ASSIGNMENTS_QUERY_KEY } from "@/hooks/useExpertAssignments";
import { FLAGS_QUERY_KEY } from "@/hooks/useExpertFlags";
import { suggestionKey } from "@/hooks/useAiPositionSuggestion";
import { generateAiPositionSuggestion } from "@/lib/api";
import { edgeFunctionErrorMessage } from "@/lib/supabaseErrors";

/** Longest a send waits for JACK; past this the email goes without a suggestion. */
const SUGGESTION_WAIT_MS = 120_000;

export function expertRequestQueryKey(billId: string | null | undefined) {
  return ["bill-expert-request", billId] as const;
}

function asRequest(row: unknown): DbBillExpertRequest {
  return row as DbBillExpertRequest;
}

export function useExpertRequest(billId: string | null | undefined) {
  return useQuery({
    queryKey: expertRequestQueryKey(billId),
    enabled: Boolean(billId),
    queryFn: async (): Promise<DbBillExpertRequest | null> => {
      if (!billId) return null;
      const { data, error } = await supabase
        .from("bill_expert_requests")
        .select(EXPERT_REQUEST_LIST_SELECT)
        .eq("bill_id", billId)
        .order("requested_at", { ascending: false })
        .limit(1);
      if (error) {
        const msg = error.message?.toLowerCase() ?? "";
        if (
          msg.includes("bill_expert_requests") ||
          msg.includes("schema cache") ||
          error.code === "PGRST205" ||
          error.code === "42P01"
        ) {
          return null;
        }
        throw error;
      }
      const latest = data?.[0] ? asRequest(data[0]) : null;
      if (
        latest &&
        (latest.status === "pending" || latest.status === "responded")
      ) {
        return latest;
      }
      return null;
    },
    staleTime: 15_000,
  });
}

export interface SendExpertRequestInput {
  billId: string;
  expertId?: string;
  oneOff?: { firstName: string; lastName: string; email: string };
  note?: string | null;
  resend?: boolean;
}

async function invokeSendExpertRequest(input: SendExpertRequestInput) {
  const { data, error } = await supabase.functions.invoke("send-expert-request", {
    body: {
      billId: input.billId,
      expertId: input.expertId,
      oneOff: input.oneOff,
      note: input.note,
      resend: input.resend,
      appBaseUrl: window.location.origin,
    },
  });
  if (error) {
    throw new Error(await edgeFunctionErrorMessage(error, "Failed to send request"));
  }
  return data as { id: string; emailSent: boolean; emailError?: string };
}

/**
 * Make sure the bill has a JACK suggestion before send-expert-request builds
 * the email, which shows the bill's active suggestion. The backend returns the
 * stored one at once and only generates when there is none. A failure or a
 * slow run never blocks the send: the email just has no suggestion block, and
 * a late result is still saved for the bill page.
 */
async function ensureAiSuggestion(
  queryClient: ReturnType<typeof useQueryClient>,
  billId: string
) {
  const generation = generateAiPositionSuggestion(billId)
    .then((result) => {
      queryClient.setQueryData(suggestionKey(billId), result);
    })
    .catch((error) => {
      console.warn("JACK suggestion unavailable; sending without it", error);
    });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, SUGGESTION_WAIT_MS);
  });
  await Promise.race([generation, timeout]);
  clearTimeout(timer);
}

function invalidateBillQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  billId: string
) {
  void queryClient.invalidateQueries({ queryKey: expertRequestQueryKey(billId) });
  void queryClient.invalidateQueries({ queryKey: ["bills", "feed"] });
  void queryClient.invalidateQueries({ queryKey: ASSIGNMENTS_QUERY_KEY });
  void queryClient.invalidateQueries({ queryKey: ["bills", "detail", billId] });
  // A new assignment clears the assignee's flag on the bill.
  void queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
}

export function useSendExpertRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: SendExpertRequestInput) => {
      await ensureAiSuggestion(queryClient, input.billId);
      return invokeSendExpertRequest(input);
    },
    onSuccess: (result, variables) => {
      invalidateBillQueries(queryClient, variables.billId);
      if (result.emailSent) {
        toast.success("Request sent");
      } else {
        toast.error(
          result.emailError
            ? `Request saved, but the email could not be sent: ${result.emailError}`
            : "Request saved, but the email could not be sent."
        );
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to send request");
    },
  });
}

export function useCancelExpertRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: {
      billId: string;
      requestId: string;
    }): Promise<void> => {
      const { data: cancelled, error } = await supabase
        .from("bill_expert_requests")
        .update({ status: "cancelled" })
        .eq("id", input.requestId)
        .eq("bill_id", input.billId)
        .eq("status", "pending")
        .select("id, expert_id")
        .maybeSingle();
      if (error) throw error;
      if (!cancelled) {
        throw new Error("This request was already answered or cancelled");
      }

      // One-off sends have expert_id null; PostgREST .eq does not match SQL NULL.
      let clear = supabase
        .from("mcpp_positions")
        .update({ expert_id: null })
        .eq("bill_id", input.billId);
      if (cancelled.expert_id) {
        clear = clear.eq("expert_id", cancelled.expert_id);
      }
      const { error: clearError } = await clear;
      if (clearError) throw clearError;
    },
    onSuccess: (_data, variables) => {
      queryClient.setQueryData(expertRequestQueryKey(variables.billId), null);
      void queryClient.invalidateQueries({ queryKey: ASSIGNMENTS_QUERY_KEY });
      queryClient.setQueriesData(
        { queryKey: ["bills", "feed"] },
        (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          const feed = old as {
            pages?: Array<{ bills: FeedBill[]; [k: string]: unknown }>;
          };
          if (!feed.pages) return old;
          return {
            ...feed,
            pages: feed.pages.map((page) => ({
              ...page,
              bills: page.bills.map((bill) =>
                bill.id === variables.billId
                  ? {
                      ...bill,
                      expertId: null,
                      expertName: null,
                      expertRequestStatus: null,
                    }
                  : bill
              ),
            })),
          };
        }
      );
      queryClient.setQueryData(
        ["bills", "detail", variables.billId],
        (old: BillDetailData | undefined) => {
          if (!old) return old;
          return {
            ...old,
            bill: {
              ...old.bill,
              expertId: null,
              expertName: null,
              expertRequestStatus: null,
            },
          };
        }
      );
      toast.success("Request cancelled");
    },
    onError: (error: Error, variables) => {
      toast.error(error.message || "Failed to cancel request");
      invalidateBillQueries(queryClient, variables.billId);
    },
  });
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { BillSuggestion } from "@/lib/billSuggestions";
import { isMissingTable } from "@/lib/supabaseErrors";

/** A confirmed link from a bill to the same bill in an earlier session. */
export interface PriorBillLink {
  id: string;
  prior: BillSuggestion;
}

/** Thrown when the bill is already linked to that prior bill. */
export const ALREADY_LINKED = "That bill is already linked.";

const PRIOR_EMBED =
  "prior:bills!cross_cycle_links_prior_bill_id_fkey(id, bill_type, bill_number, legislative_cycle, title, description)";

const linksKey = (billId: string | null) => ["cross-cycle-links", billId] as const;

/** The prior-session bills linked to `billId` (BT-02 `cross_cycle_links`), oldest session first. */
export function usePriorBillLinks(billId: string | null) {
  return useQuery({
    queryKey: linksKey(billId),
    enabled: !!billId,
    queryFn: async (): Promise<PriorBillLink[]> => {
      const { data, error } = await supabase
        .from("cross_cycle_links")
        .select(`id, ${PRIOR_EMBED}`)
        .eq("bill_id", billId!);
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      return ((data ?? []) as unknown as { id: string; prior: BillSuggestion | null }[])
        .filter((row): row is PriorBillLink => !!row.prior)
        .sort((a, b) => a.prior.legislative_cycle.localeCompare(b.prior.legislative_cycle));
    },
  });
}

/**
 * Link a bill to a prior-session bill. Phase 1 links are confirmed by hand,
 * so `match_type` is always "confirmed" and `confidence` stays empty.
 */
export function useLinkPriorBill(billId: string | null) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (priorBillId: string) => {
      const { error } = await supabase.from("cross_cycle_links").insert({
        bill_id: billId!,
        prior_bill_id: priorBillId,
        match_type: "confirmed",
        created_by: user?.id ?? null,
      });
      if (error?.code === "23505") throw new Error(ALREADY_LINKED);
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: linksKey(billId) }),
  });
}

export function useUnlinkPriorBill(billId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (linkId: string) => {
      const { error } = await supabase.from("cross_cycle_links").delete().eq("id", linkId);
      if (error) throw error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: linksKey(billId) }),
  });
}

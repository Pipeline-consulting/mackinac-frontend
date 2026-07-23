import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  type DbBill,
  type DbBillDocument,
  type DbBillStatusHistory,
  mapDbBillToFeedBill,
  type FeedBill,
} from "@/data/bills";

export interface BillDetailData {
  bill: FeedBill;
  raw: DbBill;
  history: DbBillStatusHistory[];
  documents: DbBillDocument[];
}

export function useBillDetail(billId: string | null) {
  return useQuery({
    queryKey: ["bills", "detail", billId],
    enabled: Boolean(billId),
    queryFn: async (): Promise<BillDetailData> => {
      if (!billId) throw new Error("No bill id");

      const [billRes, historyRes, docsRes] = await Promise.all([
        supabase.from("bills").select("*").eq("id", billId).single(),
        supabase
          .from("bill_status_history")
          .select("*")
          .eq("bill_id", billId)
          .order("sequence", { ascending: true }),
        supabase
          .from("bill_documents")
          .select("id,bill_id,name,document_type,file_url,file_type,source,created_at,updated_at")
          .eq("bill_id", billId)
          .order("created_at", { ascending: true }),
      ]);

      if (billRes.error) throw billRes.error;
      if (historyRes.error) throw historyRes.error;
      if (docsRes.error) throw docsRes.error;

      const raw = billRes.data as DbBill;
      return {
        bill: mapDbBillToFeedBill(raw),
        raw,
        history: (historyRes.data ?? []) as DbBillStatusHistory[],
        documents: (docsRes.data ?? []) as DbBillDocument[],
      };
    },
  });
}

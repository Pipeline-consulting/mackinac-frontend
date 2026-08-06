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

export interface BillDocumentHtml {
  id: string;
  html_content: string | null;
  document_type: string | null;
  name: string | null;
  file_url: string;
}

export function useBillDetail(billId: string | null) {
  return useQuery({
    queryKey: ["bills", "detail", billId],
    enabled: Boolean(billId),
    queryFn: async (): Promise<BillDetailData> => {
      if (!billId) throw new Error("No bill id");

      const relevanceSelect =
        "*, bill_relevance_scores(score, data_completeness, computed_at)";
      let billRes = await supabase
        .from("bills")
        .select(relevanceSelect)
        .eq("id", billId)
        .single();

      const embedMissing =
        !!billRes.error &&
        (/bill_relevance_scores|could not find a relationship/i.test(
          billRes.error.message ?? ""
        ) ||
          billRes.error.code === "PGRST200");
      if (embedMissing) {
        billRes = await supabase.from("bills").select("*").eq("id", billId).single();
      }

      const [historyRes, docsRes] = await Promise.all([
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

/** Lazy-load a single document's raw HTML (avg ~70KB; can be multi-MB). */
export function useBillDocumentHtml(documentId: string | null) {
  return useQuery({
    queryKey: ["bills", "document-html", documentId],
    enabled: Boolean(documentId),
    queryFn: async (): Promise<BillDocumentHtml> => {
      if (!documentId) throw new Error("No document id");

      const { data, error } = await supabase
        .from("bill_documents")
        .select("id,html_content,document_type,name,file_url")
        .eq("id", documentId)
        .single();

      if (error) throw error;
      return data as BillDocumentHtml;
    },
    staleTime: 5 * 60 * 1000,
  });
}

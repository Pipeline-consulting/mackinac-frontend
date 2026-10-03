import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  type DbBill,
  type DbBillDocument,
  type DbBillNote,
  type DbBillStatusHistory,
  mapDbBillToFeedBill,
  type FeedBill,
} from "@/data/bills";

export interface BillDetailData {
  bill: FeedBill;
  raw: DbBill;
  history: DbBillStatusHistory[];
  documents: DbBillDocument[];
  notes: DbBillNote[];
  /** Display name/email for bill.positionSetBy, when resolvable. */
  positionSetterLabel: string | null;
}

export interface BillDocumentHtml {
  id: string;
  html_content: string | null;
  document_type: string | null;
  name: string | null;
  file_url: string;
}

const MCPP_SELECT =
  "position, priority, department, is_published, is_watched, set_by, set_at, expert_id";

function isMissingEmbed(
  error: { message?: string; code?: string } | null,
  table: string
) {
  if (!error?.message) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes(table) ||
    msg.includes("could not find a relationship") ||
    error.code === "PGRST200"
  );
}

function sortNotesPinnedFirst(notes: DbBillNote[]): DbBillNote[] {
  return [...notes].sort((a, b) => {
    const pinDiff = Number(Boolean(b.is_pinned)) - Number(Boolean(a.is_pinned));
    if (pinDiff !== 0) return pinDiff;
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });
}

function normalizeNotes(rows: unknown[]): DbBillNote[] {
  return sortNotesPinnedFirst(
    rows.map((row) => {
      const note = row as DbBillNote & { is_pinned?: boolean | null };
      return {
        ...note,
        is_pinned: Boolean(note.is_pinned),
      };
    })
  );
}

export function useBillDetail(billId: string | null) {
  return useQuery({
    queryKey: ["bills", "detail", billId],
    enabled: Boolean(billId),
    queryFn: async (): Promise<BillDetailData> => {
      if (!billId) throw new Error("No bill id");

      const fullSelect = `*, bill_relevance_scores(score, data_completeness, computed_at, is_excluded, exclusion_topics, exclusion_rule, algo_version), mcpp_positions(${MCPP_SELECT})`;
      let billRes = await supabase
        .from("bills")
        .select(fullSelect)
        .eq("id", billId)
        .single();

      if (billRes.error && isMissingEmbed(billRes.error, "bill_relevance_scores")) {
        billRes = await supabase
          .from("bills")
          .select(`*, mcpp_positions(${MCPP_SELECT})`)
          .eq("id", billId)
          .single();
      }

      if (billRes.error && isMissingEmbed(billRes.error, "mcpp_positions")) {
        billRes = await supabase.from("bills").select("*").eq("id", billId).single();
      }

      const [historyRes, docsRes, notesRes] = await Promise.all([
        supabase
          .from("bill_status_history")
          .select("*")
          .eq("bill_id", billId)
          .order("sequence", { ascending: false }),
        supabase
          .from("bill_documents")
          .select("id,bill_id,name,document_type,file_url,file_type,source,created_at,updated_at")
          .eq("bill_id", billId)
          .order("created_at", { ascending: true }),
        supabase
          .from("bill_notes")
          .select("*")
          .eq("bill_id", billId)
          .order("created_at", { ascending: false }),
      ]);

      if (billRes.error) throw billRes.error;
      if (historyRes.error) throw historyRes.error;
      if (docsRes.error) throw docsRes.error;

      // Notes table may not be migrated yet — treat as empty.
      const notesMissing =
        !!notesRes.error &&
        (isMissingEmbed(notesRes.error, "bill_notes") ||
          /does not exist|relation/i.test(notesRes.error.message ?? ""));
      if (notesRes.error && !notesMissing) throw notesRes.error;

      const raw = billRes.data as unknown as DbBill;
      const bill = mapDbBillToFeedBill(raw);

      let positionSetterLabel: string | null = null;
      if (bill.positionSetBy) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("name, email")
          .eq("id", bill.positionSetBy)
          .maybeSingle();
        positionSetterLabel =
          profile?.name?.trim() ||
          profile?.email?.trim() ||
          null;
      }

      return {
        bill,
        raw,
        history: (historyRes.data ?? []) as DbBillStatusHistory[],
        documents: (docsRes.data ?? []) as DbBillDocument[],
        notes: notesMissing ? [] : normalizeNotes(notesRes.data ?? []),
        positionSetterLabel,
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

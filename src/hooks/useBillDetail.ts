import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  isMissingSponsorLegislator,
  isRowNotFound,
  noteSponsorLegislatorMissing,
  SPONSOR_LEGISLATOR_EMBED,
  sponsorLegislatorAvailable,
} from "@/lib/supabaseErrors";
import {
  type DbBill,
  type DbBillDocument,
  type DbBillNote,
  type DbBillStatusHistory,
  type DbFiscalAgencyAnalysis,
  mapDbBillToFeedBill,
  type FeedBill,
} from "@/data/bills";

export interface BillDetailData {
  bill: FeedBill;
  raw: DbBill;
  history: DbBillStatusHistory[];
  documents: DbBillDocument[];
  notes: DbBillNote[];
  analyses: DbFiscalAgencyAnalysis[];
  /** Display name/email for bill.positionSetBy, when resolvable. */
  positionSetterLabel: string | null;
  /** Display name/email per note author_id, when resolvable. */
  noteAuthors: Record<string, string>;
}

export interface BillDocumentHtml {
  id: string;
  html_content: string | null;
  document_type: string | null;
  name: string | null;
  file_url: string;
}

const MCPP_SELECT =
  "position, priority, department, is_watched, set_by, set_at, expert_id";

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

/** Display label (name, else email) for each user id whose profile is readable. */
export async function fetchProfileLabels(
  userIds: string[]
): Promise<Record<string, string>> {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return {};
  const { data } = await supabase
    .from("profiles")
    .select("id, name, email")
    .in("id", ids);
  const labels: Record<string, string> = {};
  for (const profile of data ?? []) {
    const label = profile.name?.trim() || profile.email?.trim();
    if (label) labels[profile.id] = label;
  }
  return labels;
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

/** The bill does not exist: removed, or a mistyped link. */
export class BillNotFoundError extends Error {
  constructor() {
    super("Bill not found");
    this.name = "BillNotFoundError";
  }
}

export function useBillDetail(billId: string | null) {
  return useQuery({
    queryKey: ["bills", "detail", billId],
    enabled: Boolean(billId),
    // A missing bill will not appear on a retry; anything else keeps the default three.
    retry: (failureCount, error) => !(error instanceof BillNotFoundError) && failureCount < 3,
    queryFn: async (): Promise<BillDetailData> => {
      if (!billId) throw new Error("No bill id");

      const fullSelect = `*, bill_relevance_scores(score, data_completeness, computed_at, is_excluded, exclusion_topics, exclusion_rule, algo_version), mcpp_positions(${MCPP_SELECT})`;
      // The sponsor's roster row (party, district, hometown), null when the
      // name has no match. Left out for a few minutes after the database said
      // the roster migration is missing (shared with the feed), and dropped
      // first if it answers that now.
      let sponsorSelect = sponsorLegislatorAvailable() ? `, ${SPONSOR_LEGISLATOR_EMBED}` : "";
      let billRes = await supabase
        .from("bills")
        .select(`${fullSelect}${sponsorSelect}`)
        .eq("id", billId)
        .single();

      if (billRes.error && sponsorSelect && isMissingSponsorLegislator(billRes.error)) {
        noteSponsorLegislatorMissing();
        sponsorSelect = "";
        billRes = await supabase
          .from("bills")
          .select(fullSelect)
          .eq("id", billId)
          .single();
      }

      if (billRes.error && isMissingEmbed(billRes.error, "bill_relevance_scores")) {
        billRes = await supabase
          .from("bills")
          .select(`*, mcpp_positions(${MCPP_SELECT})${sponsorSelect}`)
          .eq("id", billId)
          .single();
      }

      if (billRes.error && isMissingEmbed(billRes.error, "mcpp_positions")) {
        billRes = await supabase.from("bills").select("*").eq("id", billId).single();
      }

      if (isRowNotFound(billRes.error)) throw new BillNotFoundError();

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
          // A bill's versions share one insert timestamp; id keeps their order
          // the same on every load.
          .order("created_at", { ascending: true })
          .order("id", { ascending: true }),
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

      const notes = notesMissing ? [] : normalizeNotes(notesRes.data ?? []);
      // The sheet shows the setter only beside a position (PIP-1643).
      const positionSetBy = bill.position ? bill.positionSetBy : null;
      // One profiles lookup covers the position setter and every note author.
      const [labels, analyses] = await Promise.all([
        fetchProfileLabels([
          ...(positionSetBy ? [positionSetBy] : []),
          ...notes.map((note) => note.author_id),
        ]),
        fetchFiscalAnalysesForBill({
          billId,
          legislativeCycle: raw.legislative_cycle,
          billType: raw.bill_type,
          billNumber: raw.bill_number,
        }),
      ]);
      const positionSetterLabel = positionSetBy
        ? labels[positionSetBy] ?? null
        : null;

      return {
        bill,
        raw,
        history: (historyRes.data ?? []) as DbBillStatusHistory[],
        documents: (docsRes.data ?? []) as DbBillDocument[],
        notes,
        analyses,
        positionSetterLabel,
        noteAuthors: labels,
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

const ANALYSIS_LIST_SELECT =
  "id,agency,title,analysis_stage,analysis_date,link_text,file_url,file_ext,page_count,session";

function isMissingFiscalTable(error: { message?: string; code?: string } | null) {
  if (!error?.message) return false;
  return /fiscal_agency|does not exist|schema cache|pgrst/i.test(error.message);
}

async function fetchFiscalAnalysesForBill(args: {
  billId: string;
  legislativeCycle: string;
  billType: string;
  billNumber: string;
}): Promise<DbFiscalAgencyAnalysis[]> {
  const byId = await supabase
    .from("fiscal_agency_analysis_bills")
    .select("analysis_id")
    .eq("bill_id", args.billId);

  if (byId.error) {
    if (isMissingFiscalTable(byId.error)) return [];
    throw byId.error;
  }

  let analysisIds = (byId.data ?? []).map((row) => row.analysis_id);

  if (analysisIds.length === 0) {
    const byNumber = await supabase
      .from("fiscal_agency_analysis_bills")
      .select("analysis_id")
      .eq("legislative_cycle", args.legislativeCycle)
      .eq("bill_type", args.billType)
      .eq("bill_number", args.billNumber);
    if (byNumber.error) {
      if (isMissingFiscalTable(byNumber.error)) return [];
      throw byNumber.error;
    }
    analysisIds = (byNumber.data ?? []).map((row) => row.analysis_id);
  }

  if (analysisIds.length === 0) return [];

  const uniqueIds = [...new Set(analysisIds)];
  const { data, error } = await supabase
    .from("fiscal_agency_analyses")
    .select(ANALYSIS_LIST_SELECT)
    .in("id", uniqueIds)
    .eq("status", "extracted")
    // Newest first: the Analyses tab opens on the first row. Undated rows go
    // last; same-day rows put the most recently scraped first, then id so the
    // order never changes between loads.
    .order("analysis_date", { ascending: false, nullsFirst: false })
    .order("scraped_at", { ascending: false })
    .order("id", { ascending: true });

  if (error && isMissingFiscalTable(error)) return [];
  if (error) throw error;
  return (data ?? []) as DbFiscalAgencyAnalysis[];
}

export function useBillAnalysisContent(analysisId: string | null) {
  return useQuery({
    queryKey: ["bills", "fiscal-analysis", analysisId],
    enabled: Boolean(analysisId),
    queryFn: async () => {
      if (!analysisId) throw new Error("No analysis id");
      const { data, error } = await supabase
        .from("fiscal_agency_analyses")
        .select("id,content,title,file_url,agency,analysis_stage,analysis_date,link_text,page_count")
        .eq("id", analysisId)
        .single();
      if (error) throw error;
      return data;
    },
    staleTime: 5 * 60 * 1000,
  });
}

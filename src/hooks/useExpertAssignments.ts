import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  EXPERT_REQUEST_LIST_SELECT,
  cleanBillDescription,
  extractLiveExpertRequest,
  formatBillNumber,
  type BillType,
  type DbBillExpertRequest,
  type McppPositionValue,
} from "@/data/bills";
import { fetchProfileLabels } from "@/hooks/useBillDetail";
import { escapeIlike } from "@/lib/billSearch";
import { compareAssignments, type AssignmentState } from "@/lib/expertAssignments";

/** `all`: every staffer's assignments, so outstanding ones can be chased. */
export type AssignmentScope = "by-me" | "to-me" | "all";

export const ASSIGNMENTS_QUERY_KEY = ["bills", "assignments"] as const;

/**
 * Caps that keep the payload bounded. Waiting and answered rows are fetched
 * separately so a long answer history can never crowd out a waiting request,
 * and waiting rows come oldest first, so a cap could only drop the newest.
 */
const WAITING_LIMIT = 1000;
const ANSWERED_LIMIT = 500;

// `all_requests` is the bill's whole request history, so the newest-request
// rule can be applied exactly as the feed card and bill page apply it.
const ASSIGNMENT_SELECT = `${EXPERT_REQUEST_LIST_SELECT}, token_expires_at, bills!inner(id, bill_type, bill_number, title, description, legislative_cycle, ai_position_suggestions(position, basis_summary, created_at), all_requests:bill_expert_requests(id, requested_at, status))`;

interface AssignmentBillEmbed {
  id: string;
  bill_type: BillType;
  bill_number: string;
  title: string | null;
  description: string | null;
  legislative_cycle: string;
  ai_position_suggestions:
    | {
        position: McppPositionValue;
        basis_summary: string | null;
        created_at: string;
      }[]
    | null;
  all_requests: Pick<DbBillExpertRequest, "id" | "requested_at" | "status">[] | null;
}

type AssignmentRowDb = DbBillExpertRequest & {
  token_expires_at: string;
  bills: AssignmentBillEmbed | null;
};

export interface ExpertAssignment {
  requestId: string;
  billId: string;
  billNumber: string;
  title: string;
  legislativeCycle: string;
  state: AssignmentState;
  expertName: string;
  /** Who made the assignment; null when their profile cannot be read. */
  assignedBy: string | null;
  note: string | null;
  requestedAt: string;
  /** When the expert's email link stops working; a resend renews it. */
  linkExpiresAt: string;
  respondedAt: string | null;
  emailError: string | null;
  responsePosition: McppPositionValue | null;
  responsePriority: DbBillExpertRequest["response_priority"];
  responseReasoning: string | null;
  aiPosition: McppPositionValue | null;
  aiBasis: string | null;
}

function toAssignment(
  row: AssignmentRowDb,
  assignerLabels: Record<string, string>
): ExpertAssignment | null {
  const bill = row.bills;
  if (!bill) return null;
  // Only the bill's live request counts: a newer request, even a cancelled
  // one, replaces this one. It reads only `requested_at` and `status`.
  const live = extractLiveExpertRequest(bill.all_requests);
  if (live?.id !== row.id) return null;

  // Superseded suggestions are filtered in the query; the newest one left is
  // the active suggestion, as on the bill page.
  const suggestion = [...(bill.ai_position_suggestions ?? [])]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )[0];
  const billNumber = formatBillNumber(bill.bill_type, bill.bill_number);

  return {
    requestId: row.id,
    billId: bill.id,
    billNumber,
    title: bill.title?.trim() || cleanBillDescription(bill.description) || billNumber,
    legislativeCycle: bill.legislative_cycle,
    state: row.status === "responded" ? "responded" : "outstanding",
    expertName: row.expert_name,
    assignedBy: row.requested_by ? assignerLabels[row.requested_by] ?? null : null,
    note: row.note?.trim() || null,
    requestedAt: row.requested_at,
    linkExpiresAt: row.token_expires_at,
    respondedAt: row.responded_at,
    emailError: row.email_error,
    responsePosition: row.response_position,
    responsePriority: row.response_priority,
    responseReasoning: row.response_reasoning?.trim() || null,
    aiPosition: suggestion?.position ?? null,
    aiBasis: suggestion?.basis_summary?.trim() || null,
  };
}

/**
 * Only a table that does not exist yet reads as "no assignments". A broken
 * embed or a permission error must reach the page's error banner.
 */
function isMissingTable(error: { code?: string }) {
  return error.code === "PGRST205" || error.code === "42P01";
}

interface AssignmentFilter {
  /** `by-me`: the auth user id that made the assignment. `to-me`: the login email. Unused for `all`. */
  by: string;
}

function assignmentsQuery(
  scope: AssignmentScope,
  by: string,
  status: "pending" | "responded"
) {
  let query = supabase
    .from("bill_expert_requests")
    .select(ASSIGNMENT_SELECT)
    .eq("status", status)
    .is("bills.ai_position_suggestions.superseded_by", null);
  if (scope === "by-me") query = query.eq("requested_by", by);
  else if (scope === "to-me") query = query.ilike("expert_email", escapeIlike(by));
  return query;
}

async function fetchAssignments(
  scope: AssignmentScope,
  { by }: AssignmentFilter
): Promise<ExpertAssignment[]> {
  const [waiting, answered] = await Promise.all([
    // Longest-waiting first: those are the ones the page exists to show.
    assignmentsQuery(scope, by, "pending")
      .order("requested_at", { ascending: true })
      .limit(WAITING_LIMIT),
    assignmentsQuery(scope, by, "responded")
      .order("responded_at", { ascending: false, nullsFirst: false })
      .limit(ANSWERED_LIMIT),
  ]);
  const error = waiting.error ?? answered.error;
  if (error) {
    if (isMissingTable(error)) return [];
    throw error;
  }

  const rows = [...(waiting.data ?? []), ...(answered.data ?? [])] as unknown as AssignmentRowDb[];
  // Your own name adds nothing on the list you made yourself.
  const assignerLabels =
    scope === "by-me"
      ? {}
      : await fetchProfileLabels(
          rows.map((row) => row.requested_by).filter((id): id is string => Boolean(id))
        );

  return rows
    .map((row) => toAssignment(row, assignerLabels))
    .filter((row): row is ExpertAssignment => row !== null)
    .sort(compareAssignments);
}

/**
 * One view over `bill_expert_requests`, the same rows the bill page and the
 * email link write to, so an email reply and an in-app reply look identical.
 */
export function useExpertAssignments(
  scope: AssignmentScope,
  by: string | null | undefined,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: [...ASSIGNMENTS_QUERY_KEY, scope, scope === "all" ? null : by],
    enabled: (scope === "all" || Boolean(by)) && (options.enabled ?? true),
    queryFn: () => fetchAssignments(scope, { by: by ?? "" }),
    staleTime: 30_000,
    // Replies arrive from the email link, outside this app, so an open page
    // checks again on its own (paused while the tab is hidden).
    refetchInterval: 60_000,
  });
}

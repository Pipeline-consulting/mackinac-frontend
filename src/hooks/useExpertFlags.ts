import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  EXPERT_FLAG_SELECT,
  cleanBillDescription,
  expertDisplayName,
  formatBillNumber,
  type BillType,
  type DbBillExpertFlag,
} from "@/data/bills";
import { fetchProfileLabels } from "@/hooks/useBillDetail";
import { escapeIlike } from "@/lib/billSearch";
import { nextSeenMark } from "@/lib/expertFlags";
import { edgeFunctionErrorMessage, isMissingTable } from "@/lib/supabaseErrors";

/** Flags are written by an edge function and read by the pages below. */
export const FLAGS_QUERY_KEY = ["bills", "flags"] as const;

interface FlagExpertEmbed {
  first_name: string;
  last_name: string;
  is_active: boolean;
}

type BillFlagRowDb = DbBillExpertFlag & {
  bill_experts: FlagExpertEmbed | null;
};

export interface BillFlag {
  id: string;
  expertId: string;
  expertName: string;
  /** A deactivated expert keeps their name on a past flag. */
  expertActive: boolean;
  note: string | null;
  flaggedAt: string;
  /** Who flagged; null when their profile cannot be read. */
  flaggedBy: string | null;
  emailError: string | null;
}

/** Everyone flagged on one bill, newest first. */
export function useBillFlags(billId: string | null | undefined) {
  return useQuery({
    queryKey: [...FLAGS_QUERY_KEY, "bill", billId],
    enabled: Boolean(billId),
    queryFn: async (): Promise<BillFlag[]> => {
      const { data, error } = await supabase
        .from("bill_expert_flags")
        .select(
          `${EXPERT_FLAG_SELECT}, bill_experts(first_name, last_name, is_active)`
        )
        .eq("bill_id", billId ?? "")
        .order("flagged_at", { ascending: false });
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      const rows = (data ?? []) as unknown as BillFlagRowDb[];
      const labels = await fetchProfileLabels(
        rows.map((row) => row.flagged_by).filter((id): id is string => Boolean(id))
      );
      return rows.map((row) => ({
        id: row.id,
        expertId: row.expert_id,
        expertName: row.bill_experts
          ? expertDisplayName(row.bill_experts.first_name, row.bill_experts.last_name)
          : "Expert",
        expertActive: row.bill_experts?.is_active ?? true,
        note: row.note?.trim() || null,
        flaggedAt: row.flagged_at,
        flaggedBy: row.flagged_by ? labels[row.flagged_by] ?? null : null,
        emailError: row.email_error,
      }));
    },
    staleTime: 15_000,
  });
}

function invalidateFlagQueries(queryClient: ReturnType<typeof useQueryClient>) {
  void queryClient.invalidateQueries({ queryKey: FLAGS_QUERY_KEY });
  // The feed card marker and the Flagged filter read the same rows.
  void queryClient.invalidateQueries({ queryKey: ["bills", "feed"] });
}

export interface FlagExpertInput {
  billId: string;
  expertId: string;
  note?: string | null;
  expertName: string;
}

async function invokeSendExpertFlag(input: FlagExpertInput) {
  const { data, error } = await supabase.functions.invoke("send-expert-flag", {
    body: {
      billId: input.billId,
      expertId: input.expertId,
      note: input.note,
      appBaseUrl: window.location.origin,
    },
  });
  if (error) {
    throw new Error(await edgeFunctionErrorMessage(error, "Failed to flag expert"));
  }
  return data as { id: string; emailSent: boolean; emailError?: string };
}

export function useFlagExpert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: invokeSendExpertFlag,
    onSuccess: (result, variables) => {
      invalidateFlagQueries(queryClient);
      if (result.emailSent) {
        toast.success(`${variables.expertName} was flagged`);
      } else {
        // The flag itself is saved; only the FYI email failed.
        toast.error(
          result.emailError
            ? `${variables.expertName} was flagged, but the email could not be sent: ${result.emailError}`
            : `${variables.expertName} was flagged, but the email could not be sent.`
        );
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to flag expert");
    },
  });
}

/** Removing a flag deletes only the flag row; positions are never touched. */
export function useRemoveFlag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (input: { flagId: string; expertName: string }) => {
      const { error } = await supabase
        .from("bill_expert_flags")
        .delete()
        .eq("id", input.flagId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      invalidateFlagQueries(queryClient);
      toast.success(`Flag removed for ${variables.expertName}`);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Failed to remove flag");
    },
  });
}

// ---------------------------------------------------------------------------
// On my radar: the logged-in expert's flags
// ---------------------------------------------------------------------------

interface RadarBillEmbed {
  id: string;
  bill_type: BillType;
  bill_number: string;
  title: string | null;
  description: string | null;
  legislative_cycle: string;
  status: string | null;
}

type RadarRowDb = DbBillExpertFlag & { bills: RadarBillEmbed | null };

export interface RadarItem {
  flagId: string;
  billId: string;
  billNumber: string;
  title: string;
  legislativeCycle: string;
  status: string | null;
  note: string | null;
  flaggedAt: string;
  flaggedBy: string | null;
}

/** The radar lists the newest flags up to this many and says so when it is cut. */
export const RADAR_LIMIT = 500;

/**
 * The bills flagged for the logged-in expert. The login email is matched to the
 * roster email, the same join Assigned to me uses. Nothing is owed on these, so
 * there is no waiting or answered state.
 */
export function useRadarFlags(email: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: [...FLAGS_QUERY_KEY, "radar", email?.trim().toLowerCase() ?? null],
    enabled: Boolean(email?.trim()) && enabled,
    queryFn: async (): Promise<RadarItem[]> => {
      const { data, error } = await supabase
        .from("bill_expert_flags")
        .select(
          `${EXPERT_FLAG_SELECT}, bill_experts!inner(email), bills!inner(id, bill_type, bill_number, title, description, legislative_cycle, status)`
        )
        .ilike("bill_experts.email", escapeIlike(email?.trim() ?? ""))
        .order("flagged_at", { ascending: false })
        .limit(RADAR_LIMIT);
      if (error) {
        if (isMissingTable(error)) return [];
        throw error;
      }
      const rows = (data ?? []) as unknown as RadarRowDb[];
      const labels = await fetchProfileLabels(
        rows.map((row) => row.flagged_by).filter((id): id is string => Boolean(id))
      );
      return rows.flatMap((row) => {
        const bill = row.bills;
        if (!bill) return [];
        const billNumber = formatBillNumber(bill.bill_type, bill.bill_number);
        return [
          {
            flagId: row.id,
            billId: bill.id,
            billNumber,
            title:
              bill.title?.trim() || cleanBillDescription(bill.description) || billNumber,
            legislativeCycle: bill.legislative_cycle,
            status: bill.status,
            note: row.note?.trim() || null,
            flaggedAt: row.flagged_at,
            flaggedBy: row.flagged_by ? labels[row.flagged_by] ?? null : null,
          },
        ];
      });
    },
    staleTime: 30_000,
    // A flag is made by someone else, so an open page checks again on its own.
    refetchInterval: 60_000,
  });
}

// ---------------------------------------------------------------------------
// Nav badge: flags added since the expert last opened On my radar
// ---------------------------------------------------------------------------

function seenKey(userId: string) {
  return `radarSeenAt:${userId}`;
}

/**
 * The newest `flagged_at` this browser has shown the expert on their radar, or
 * null before the first visit. It is a server time, so a wrong laptop clock
 * cannot hide or repeat a flag.
 */
export function readRadarSeenMark(userId: string): string | null {
  try {
    const raw = window.localStorage.getItem(seenKey(userId));
    if (!raw) return null;
    // Earlier builds stored the browser clock in milliseconds.
    if (/^\d+$/.test(raw)) return new Date(Number(raw)).toISOString();
    return Number.isNaN(Date.parse(raw)) ? null : raw;
  } catch {
    return null;
  }
}

function writeRadarSeenMark(userId: string, mark: string) {
  try {
    window.localStorage.setItem(seenKey(userId), mark);
  } catch {
    // Private mode or blocked storage: the badge just stays until next time.
  }
}

/** How many flags for this login were added since the radar was last opened. */
export function useRadarBadgeCount(
  userId: string | null | undefined,
  email: string | null | undefined,
  enabled = true
) {
  return useQuery({
    queryKey: [...FLAGS_QUERY_KEY, "badge", userId ?? null],
    enabled: Boolean(userId && email?.trim()) && enabled,
    queryFn: async (): Promise<number> => {
      if (!userId || !email) return 0;
      // A count, not rows: the badge runs for every Bill Tracker login.
      let query = supabase
        .from("bill_expert_flags")
        .select("id, bill_experts!inner(email)", { count: "exact", head: true })
        .ilike("bill_experts.email", escapeIlike(email.trim()));
      const seen = readRadarSeenMark(userId);
      if (seen) query = query.gt("flagged_at", seen);
      const { count, error } = await query;
      if (error) {
        if (isMissingTable(error)) return 0;
        throw error;
      }
      return count ?? 0;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

/**
 * Marks the radar as seen up to the newest flag on it, again whenever a newer
 * one arrives while the tab is open, and returns when it was last seen before
 * this visit so newer rows can be marked "New".
 */
export function useMarkRadarSeen(
  userId: string | null | undefined,
  ready: boolean,
  newestFlaggedAt: string | null | undefined
): number | null {
  const queryClient = useQueryClient();
  const previous = useRef<number | null | undefined>(undefined);
  if (previous.current === undefined && userId) {
    const mark = readRadarSeenMark(userId);
    previous.current = mark ? Date.parse(mark) : null;
  }

  useEffect(() => {
    if (!userId || !ready) return;
    const next = nextSeenMark(readRadarSeenMark(userId), newestFlaggedAt);
    if (next) writeRadarSeenMark(userId, next);
    queryClient.setQueryData([...FLAGS_QUERY_KEY, "badge", userId], 0);
  }, [userId, ready, newestFlaggedAt, queryClient]);

  return previous.current ?? null;
}

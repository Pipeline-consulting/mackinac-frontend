import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  BILLS_PAGE_SIZE,
  DEFAULT_LEGISLATIVE_CYCLE,
  KNOWN_LEGISLATIVE_CYCLES,
  type BillChamber,
  type BillSortField,
  type BillStatusDb,
  type DbBill,
  type BillFeedStats,
  billTypesForChamber,
  mapDbBillToFeedBill,
  type FeedBill,
} from "@/data/bills";

export interface BillFeedFilters {
  cycle?: string;
  chamber?: BillChamber | "all";
  status?: BillStatusDb | "all";
  impactArea?: string | "all";
  search?: string;
  sortBy?: BillSortField;
  page?: number;
  pageSize?: number;
}

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

const RELEVANCE_EMBED =
  "*, bill_relevance_scores(score, data_completeness, computed_at)";

function buildBillsQuery(
  filters: BillFeedFilters,
  options?: { withRelevance?: boolean }
) {
  const cycle = filters.cycle ?? DEFAULT_LEGISLATIVE_CYCLE;
  const page = filters.page ?? 0;
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const sortBy = filters.sortBy ?? "last_action_at";
  const select =
    options?.withRelevance === false ? "*" : RELEVANCE_EMBED;

  let query = supabase
    .from("bills")
    .select(select, {
      count: "exact",
    })
    .eq("legislative_cycle", cycle);

  const chamberTypes = billTypesForChamber(filters.chamber ?? "all");
  if (chamberTypes) {
    query = query.in("bill_type", chamberTypes);
  }

  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  if (filters.impactArea && filters.impactArea !== "all") {
    query = query.contains("impact_areas", [filters.impactArea]);
  }

  const search = filters.search?.trim();
  if (search) {
    const q = escapeIlike(search);
    query = query.or(
      [
        `title.ilike.%${q}%`,
        `description.ilike.%${q}%`,
        `sponsor.ilike.%${q}%`,
        `bill_number.ilike.%${q}%`,
        `source_id.ilike.%${q}%`,
      ].join(",")
    );
  }

  query = query
    .order(sortBy, { ascending: false, nullsFirst: false })
    .range(from, to);

  return query;
}

function isMissingRelevanceEmbed(error: { message?: string; code?: string } | null) {
  if (!error?.message) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("bill_relevance_scores") ||
    msg.includes("could not find a relationship") ||
    error.code === "PGRST200"
  );
}

export function useBills(filters: BillFeedFilters) {
  return useQuery({
    queryKey: ["bills", "feed", filters],
    queryFn: async () => {
      const { data, error, count } = await buildBillsQuery(filters);
      if (error && isMissingRelevanceEmbed(error)) {
        // Table/migration not applied yet — keep the feed usable without scores.
        const fallback = await buildBillsQuery(filters, { withRelevance: false });
        if (fallback.error) throw fallback.error;
        const rows = (fallback.data ?? []) as DbBill[];
        return {
          bills: rows.map(mapDbBillToFeedBill),
          totalCount: fallback.count ?? 0,
          page: filters.page ?? 0,
          pageSize: filters.pageSize ?? BILLS_PAGE_SIZE,
        };
      }
      if (error) throw error;
      const rows = (data ?? []) as DbBill[];
      return {
        bills: rows.map(mapDbBillToFeedBill),
        totalCount: count ?? 0,
        page: filters.page ?? 0,
        pageSize: filters.pageSize ?? BILLS_PAGE_SIZE,
      };
    },
    placeholderData: (prev) => prev,
  });
}

export function useBillFeedStats(cycle: string = DEFAULT_LEGISLATIVE_CYCLE) {
  return useQuery({
    queryKey: ["bills", "stats", cycle],
    queryFn: async (): Promise<BillFeedStats> => {
      const base = () =>
        supabase
          .from("bills")
          .select("id", { count: "exact", head: true })
          .eq("legislative_cycle", cycle);

      const [totalRes, houseRes, senateRes, committeeRes, signedRes] = await Promise.all([
        base(),
        base().in("bill_type", ["HB", "HR", "HCR", "HJR"]),
        base().in("bill_type", ["SB", "SR", "SCR", "SJR"]),
        base().eq("status", "in_committee"),
        base().eq("status", "signed"),
      ]);

      const firstError =
        totalRes.error ||
        houseRes.error ||
        senateRes.error ||
        committeeRes.error ||
        signedRes.error;
      if (firstError) throw firstError;

      return {
        total: totalRes.count ?? 0,
        house: houseRes.count ?? 0,
        senate: senateRes.count ?? 0,
        inCommittee: committeeRes.count ?? 0,
        signed: signedRes.count ?? 0,
      };
    },
    staleTime: 60_000,
  });
}

/** Distinct impact areas for filter dropdown (sample from recent bills). */
export function useBillImpactAreas(cycle: string = DEFAULT_LEGISLATIVE_CYCLE) {
  return useQuery({
    queryKey: ["bills", "impact-areas", cycle],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("bills")
        .select("impact_areas")
        .eq("legislative_cycle", cycle)
        .not("impact_areas", "eq", "{}")
        .limit(500);
      if (error) throw error;
      const set = new Set<string>();
      for (const row of data ?? []) {
        for (const area of (row.impact_areas as string[]) ?? []) {
          if (area) set.add(area);
        }
      }
      return Array.from(set).sort((a, b) => a.localeCompare(b));
    },
    staleTime: 300_000,
  });
}

export interface LegislativeCycleOption {
  cycle: string;
  billCount: number;
}

/**
 * Discover cycles that have bills via exact HEAD counts.
 * Safe under PostgREST max-rows caps (unlike sampling bill rows).
 */
async function fetchCyclesViaHeadCounts(): Promise<LegislativeCycleOption[]> {
  const results = await Promise.all(
    KNOWN_LEGISLATIVE_CYCLES.map(async (cycle) => {
      const { count, error } = await supabase
        .from("bills")
        .select("id", { count: "exact", head: true })
        .eq("legislative_cycle", cycle);
      if (error) throw error;
      return { cycle, billCount: count ?? 0 };
    })
  );

  return results
    .filter((row) => row.billCount > 0)
    .sort((a, b) => b.cycle.localeCompare(a.cycle));
}

/** Distinct legislative cycles present in the DB (for session dropdown). */
export function useLegislativeCycles() {
  return useQuery({
    queryKey: ["bills", "legislative-cycles"],
    queryFn: async (): Promise<LegislativeCycleOption[]> => {
      const { data, error } = await supabase
        .from("legislative_cycles")
        .select("legislative_cycle, bill_count")
        .order("legislative_cycle", { ascending: false });

      if (!error && data && data.length > 0) {
        return data.map((row) => ({
          cycle: row.legislative_cycle,
          billCount: Number(row.bill_count ?? 0),
        }));
      }

      // View missing / empty — probe known biennia with exact counts
      return fetchCyclesViaHeadCounts();
    },
    staleTime: 300_000,
  });
}

export type { FeedBill };

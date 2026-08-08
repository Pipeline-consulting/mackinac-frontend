import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  BILLS_PAGE_SIZE,
  DEFAULT_LEGISLATIVE_CYCLE,
  KNOWN_LEGISLATIVE_CYCLES,
  type BillChamber,
  type BillSortOption,
  type BillStatusDb,
  type DbBill,
  type BillFeedStats,
  type PositionFilter,
  billTypesForChamber,
  mapDbBillToFeedBill,
  sortAscendingFromOption,
  sortFieldFromOption,
  type FeedBill,
} from "@/data/bills";

export interface BillFeedFilters {
  cycle?: string;
  chamber?: BillChamber | "all";
  status?: BillStatusDb | "all";
  impactArea?: string | "all";
  position?: PositionFilter;
  search?: string;
  sort?: BillSortOption;
  pageSize?: number;
}

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

const FULL_EMBED =
  "*, bill_relevance_scores(score, data_completeness, computed_at), mcpp_positions(position, priority, director_assignment, is_published)";
const NO_RELEVANCE_EMBED =
  "*, mcpp_positions(position, priority, director_assignment, is_published)";
const BILLS_ONLY = "*";

type EmbedMode = "full" | "no-relevance" | "bills-only";

function selectForMode(mode: EmbedMode): string {
  if (mode === "full") return FULL_EMBED;
  if (mode === "no-relevance") return NO_RELEVANCE_EMBED;
  return BILLS_ONLY;
}

function buildBillsQuery(
  filters: BillFeedFilters,
  page: number,
  mode: EmbedMode
) {
  const cycle = filters.cycle ?? DEFAULT_LEGISLATIVE_CYCLE;
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const sort = filters.sort ?? "newest";
  const sortBy = sortFieldFromOption(sort);
  const ascending = sortAscendingFromOption(sort);
  const positionFilter = filters.position ?? "all";

  // Inner-join when filtering to bills that have a specific stance.
  const needsInnerPosition =
    positionFilter !== "all" && positionFilter !== "unset";

  let select = selectForMode(mode);
  if (needsInnerPosition && mode !== "bills-only") {
    select = select.replace(
      "mcpp_positions(",
      "mcpp_positions!inner("
    );
  }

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

  if (needsInnerPosition) {
    query = query.eq("mcpp_positions.position", positionFilter);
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
    .order(sortBy, { ascending, nullsFirst: false })
    .range(from, to);

  return query;
}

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

async function fetchBillsPage(filters: BillFeedFilters, page: number) {
  let mode: EmbedMode = "full";
  let result = await buildBillsQuery(filters, page, mode);

  if (result.error && isMissingEmbed(result.error, "bill_relevance_scores")) {
    mode = "no-relevance";
    result = await buildBillsQuery(filters, page, mode);
  }

  if (result.error && isMissingEmbed(result.error, "mcpp_positions")) {
    mode = "bills-only";
    // Position filter can't be applied without the table — ignore it.
    result = await buildBillsQuery(
      { ...filters, position: "all" },
      page,
      mode
    );
  }

  if (result.error) throw result.error;

  let bills = ((result.data ?? []) as unknown as DbBill[]).map(
    mapDbBillToFeedBill
  );

  // "No position" / unset: bills with null position or no mcpp_positions row.
  // PostgREST can't express NOT EXISTS cleanly; filter client-side on the page.
  if (filters.position === "unset") {
    bills = bills.filter((b) => b.position == null);
  }

  return {
    bills,
    totalCount: result.count ?? 0,
    page,
    pageSize: filters.pageSize ?? BILLS_PAGE_SIZE,
  };
}

export function useBills(filters: BillFeedFilters) {
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;

  return useInfiniteQuery({
    queryKey: ["bills", "feed", filters],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => fetchBillsPage(filters, pageParam),
    getNextPageParam: (lastPage) => {
      const loaded = (lastPage.page + 1) * lastPage.pageSize;
      if (loaded >= lastPage.totalCount) return undefined;
      return lastPage.page + 1;
    },
    placeholderData: (prev) => prev,
    select: (data) => {
      const bills = data.pages.flatMap((p) => p.bills);
      const totalCount = data.pages[0]?.totalCount ?? 0;
      return {
        bills,
        totalCount,
        pageSize,
        loadedCount: bills.length,
      };
    },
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

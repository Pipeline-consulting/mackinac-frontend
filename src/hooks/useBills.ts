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
  type BillPriority,
  type DepartmentFilter,
  type PositionFilter,
  billTypesForChamber,
  isRelevanceSort,
  mapDbBillToFeedBill,
  sortAscendingFromOption,
  sortFieldFromOption,
  type FeedBill,
} from "@/data/bills";

export type VisibilityFilter = "all" | "public" | "private";

export interface BillFeedFilters {
  cycle?: string;
  chamber?: BillChamber | "all";
  status?: BillStatusDb | "all";
  impactArea?: string | "all";
  position?: PositionFilter;
  priority?: BillPriority | "all";
  department?: DepartmentFilter;
  watch?: boolean;
  visibility?: VisibilityFilter;
  search?: string;
  sort?: BillSortOption;
  pageSize?: number;
}

function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

const FULL_EMBED =
  "*, bill_relevance_scores(score, data_completeness, computed_at, is_excluded, exclusion_topics, exclusion_rule), mcpp_positions(position, priority, department, is_published, is_watched)";
const NO_RELEVANCE_EMBED =
  "*, mcpp_positions(position, priority, department, is_published, is_watched)";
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
  mode: EmbedMode,
  excludeGated = true
) {
  const cycle = filters.cycle ?? DEFAULT_LEGISLATIVE_CYCLE;
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const from = page * pageSize;
  const to = from + pageSize - 1;
  const sort = filters.sort ?? "newest";
  const sortByRelevance = isRelevanceSort(sort);
  const sortBy = sortFieldFromOption(sort);
  const ascending = sortAscendingFromOption(sort);
  const positionFilter = filters.position ?? "all";
  const priorityFilter = filters.priority ?? "all";
  const departmentFilter = filters.department ?? "all";
  const watchFilter = Boolean(filters.watch);
  const visibilityFilter = filters.visibility ?? "all";

  // Inner-join when filtering by a specific stance, any position, priority, watch, or visibility.
  const needsInnerPosition =
    (positionFilter !== "all" && positionFilter !== "unset") ||
    priorityFilter !== "all" ||
    departmentFilter !== "all" ||
    watchFilter ||
    visibilityFilter !== "all";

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

  // PIP-978 — hide bills gated out by the topic exclusion gate. Filters on the
  // denormalised `bills` column, not the embedded score row: a filter on an
  // embed narrows the embed rather than the parent rows, and `!inner` would
  // drop every unscored bill (still the overwhelming majority). Column defaults
  // to false, so unscored bills keep showing.
  if (excludeGated) {
    query = query.eq("relevance_excluded", false);
  }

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

  if (
    needsInnerPosition &&
    positionFilter !== "all" &&
    positionFilter !== "unset" &&
    positionFilter !== "positioned"
  ) {
    query = query.eq("mcpp_positions.position", positionFilter);
  }

  if (positionFilter === "positioned") {
    query = query.not("mcpp_positions.position", "is", null);
  }

  if (priorityFilter !== "all") {
    query = query.eq("mcpp_positions.priority", priorityFilter);
  }

  // `department=cs.{slug}` — "has this department", so it keeps working
  // unchanged if the UI ever goes multi-select (BT-36).
  if (departmentFilter !== "all") {
    query = query.contains("mcpp_positions.department", [departmentFilter]);
  }

  if (watchFilter) {
    query = query.eq("mcpp_positions.is_watched", true);
  }

  if (visibilityFilter !== "all") {
    query = query.eq(
      "mcpp_positions.is_published",
      visibilityFilter === "public"
    );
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

  if (sortByRelevance && mode === "full") {
    // Order the *parent* bills rows by the embedded to-one score column.
    // (`referencedTable` in .order() only sorts rows inside the embed — a
    // no-op for a one-row embed — which left the feed in UUID order.)
    // nullsFirst:false keeps unscored bills at the end in both directions:
    // "no score yet" is not the same as "scored low".
    query = query.order("bill_relevance_scores(score)", {
      ascending: sort === "relevance_asc",
      nullsFirst: false,
    });
    // Tie-break equal/missing scores by recency so that tail stays useful.
    query = query.order("last_action_at", {
      ascending: false,
      nullsFirst: false,
    });
  } else {
    query = query.order(sortBy, { ascending, nullsFirst: false });
  }

  query = query.order("id", { ascending: true }).range(from, to);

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

function isMissingColumn(
  error: { message?: string; code?: string } | null,
  column: string
) {
  if (!error) return false;
  // PostgREST surfaces an unknown column as 42703 / PGRST204.
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    Boolean(error.message?.toLowerCase().includes(column))
  );
}

async function fetchBillsPage(filters: BillFeedFilters, page: number) {
  let mode: EmbedMode = "full";
  // Degrades if the frontend ships ahead of the PIP-978 migration: without the
  // column the feed shows everything (as it does today) instead of erroring.
  let excludeGated = true;
  let result = await buildBillsQuery(filters, page, mode, excludeGated);

  if (result.error && isMissingColumn(result.error, "relevance_excluded")) {
    excludeGated = false;
    result = await buildBillsQuery(filters, page, mode, excludeGated);
  }

  if (result.error && isMissingEmbed(result.error, "bill_relevance_scores")) {
    mode = "no-relevance";
    result = await buildBillsQuery(filters, page, mode, excludeGated);
  }

  if (result.error && isMissingEmbed(result.error, "mcpp_positions")) {
    mode = "bills-only";
    // Position/priority/department filters can't be applied without the table.
    result = await buildBillsQuery(
      {
        ...filters,
        position: "all",
        priority: "all",
        department: "all",
        watch: false,
        visibility: "all",
      },
      page,
      mode,
      excludeGated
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
    staleTime: 60_000,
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
      // Each tile is clickable and lands on the filtered feed, so these counts
      // must use the same exclusion condition the list query does — otherwise
      // a tile advertises a number its own feed cannot show, and
      // BillBackfillPage's "X of Y positioned" denominator is inflated too.
      const buildStatQueries = (excludeGated: boolean) => {
        const gate = <T extends { eq: (c: string, v: unknown) => T }>(q: T) =>
          excludeGated ? q.eq("relevance_excluded", false) : q;
        return Promise.all([
          gate(
            supabase
              .from("bills")
              .select("id", { count: "exact", head: true })
              .eq("legislative_cycle", cycle)
          ),
          gate(
            supabase
              .from("bills")
              .select("id, mcpp_positions!inner(id)", {
                count: "exact",
                head: true,
              })
              .eq("legislative_cycle", cycle)
              .not("mcpp_positions.position", "is", null)
          ),
          gate(
            supabase
              .from("bills")
              .select("id, mcpp_positions!inner(id)", {
                count: "exact",
                head: true,
              })
              .eq("legislative_cycle", cycle)
              .eq("mcpp_positions.priority", "high")
          ),
        ]);
      };

      let [trackedRes, positionedRes, highPriorityRes] =
        await buildStatQueries(true);

      // Same deploy-order fallback as the list query: without the column,
      // count everything rather than erroring.
      if (
        [trackedRes, positionedRes, highPriorityRes].some((r) =>
          isMissingColumn(r.error, "relevance_excluded")
        )
      ) {
        [trackedRes, positionedRes, highPriorityRes] =
          await buildStatQueries(false);
      }

      // If mcpp_positions isn't available yet, fall back to tracked-only stats.
      if (
        positionedRes.error &&
        isMissingEmbed(positionedRes.error, "mcpp_positions")
      ) {
        if (trackedRes.error) throw trackedRes.error;
        return {
          totalTracked: trackedRes.count ?? 0,
          totalPositioned: 0,
          totalHighPriority: 0,
        };
      }

      const firstError =
        trackedRes.error || positionedRes.error || highPriorityRes.error;
      if (firstError) throw firstError;

      return {
        totalTracked: trackedRes.count ?? 0,
        totalPositioned: positionedRes.count ?? 0,
        totalHighPriority: highPriorityRes.count ?? 0,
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

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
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
  type ExpertFilterRole,
  type PositionFilter,
  billTypesForChamber,
  isRelevanceSort,
  mapDbBillToFeedBill,
  sortAscendingFromOption,
  sortFieldFromOption,
  type FeedBill,
} from "@/data/bills";
import { billNumberPageWindow } from "@/lib/billNumberPage";
import {
  escapeIlike,
  keywordOrGroup,
  keywordSearchFilter,
  parseBillSearch,
  type ParsedBillSearch,
} from "@/lib/billSearch";
import { sortOfficialCategories } from "@/lib/officialCategories";
import { listedSponsors, type BillSponsor } from "@/lib/billSponsors";
import {
  BLANK_COMMITTEE_PATTERN,
  NO_COMMITTEE,
  NO_COMMITTEE_FILTER,
  committeeMatch,
  listedCommittees,
  remainingPageRanges,
  type BillCommitteeList,
} from "@/lib/billCommittees";
import { supabase as untypedSupabase } from "@/lib/supabase";
import { billsFeedKey } from "@/lib/billsFeedKey";
import { isMissingTable } from "@/lib/supabaseErrors";

export interface BillFeedFilters {
  cycle?: string;
  chamber?: BillChamber | "all";
  status?: BillStatusDb | "all";
  impactArea?: string | "all";
  position?: PositionFilter;
  priority?: BillPriority | "all";
  department?: DepartmentFilter;
  expert?: string | "all";
  /** What the expert filter matches; only used when a specific expert is chosen. */
  expertRole?: ExpertFilterRole;
  watch?: boolean;
  /** Bills with at least one `bill_status_history.skipped_committee` row. */
  skippedCommittee?: boolean;
  /** Saved personal tag id, or `"all"`. */
  tag?: string | "all";
  /** Primary sponsor, trimmed as `bills.sponsor_sort` holds it (PIP-1522), or `"all"`. */
  sponsor?: string | "all";
  /**
   * Committee name in any capitalization, `NO_COMMITTEE` for bills with none,
   * or `"all"` (PIP-1535).
   */
  committee?: string | "all";
  /**
   * Internal to the Committee sort over every committee (`runFeedQuery`):
   * only named committees, or only bills with none.
   */
  committeeTier?: "named" | "none";
  search?: string;
  /** When true, the feed query is not limited to `cycle`. */
  allSessions?: boolean;
  sort?: BillSortOption;
  pageSize?: number;
}

const MCPP_EMBED =
  "mcpp_positions(position, priority, department, is_watched, expert_id)";
const REQUEST_EMBED =
  "bill_expert_requests(status, expert_name, expert_id, requested_at)";
// Who is flagged for awareness, shown on the card. Added to whichever embed
// mode runs, and dropped on its own if the flags table is not migrated yet.
const FLAG_EMBED =
  "bill_expert_flags(expert_id, bill_experts(first_name, last_name))";
// The same table again, inner-joined, so filtering on one expert's flag does
// not hide the bill's other flags from the card.
const FLAG_FILTER_EMBED = "flag_filter:bill_expert_flags!inner(expert_id)";
const RELEVANCE_EMBED =
  "bill_relevance_scores(score, data_completeness, computed_at, is_excluded, exclusion_topics, exclusion_rule, algo_version)";
// The primary sponsor's roster row (party, district, hometown), or null when
// the sponsor name has no match. A computed relationship (the
// sponsor_legislator(bills) function), added to whichever embed mode runs and
// dropped on its own if the roster migration is not applied yet.
const SPONSOR_EMBED =
  "sponsor_legislator(chamber, district, party, hometown, name)";
const FULL_EMBED = `*, ${RELEVANCE_EMBED}, ${MCPP_EMBED}, ${REQUEST_EMBED}`;
const NO_RELEVANCE_EMBED = `*, ${MCPP_EMBED}, ${REQUEST_EMBED}`;
const NO_REQUESTS_EMBED = `*, ${RELEVANCE_EMBED}, ${MCPP_EMBED}`;
const BILLS_ONLY = "*";

type EmbedMode = "full" | "no-relevance" | "no-requests" | "bills-only";

function selectForMode(mode: EmbedMode): string {
  if (mode === "full") return FULL_EMBED;
  if (mode === "no-relevance") return NO_RELEVANCE_EMBED;
  if (mode === "no-requests") return NO_REQUESTS_EMBED;
  return BILLS_ONLY;
}

/** How search predicates are applied. `bill_number` is split across two queries. */
type SearchApply =
  | ParsedBillSearch
  | { kind: "bill_number_exact"; billNumber: string }
  | { kind: "bill_number_residual"; billNumber: string };

type QueryRange = { from: number; to: number };

function buildBillsQuery(
  filters: BillFeedFilters,
  mode: EmbedMode,
  options: {
    range: QueryRange;
    search: SearchApply | null;
    /** Order "Not enough data" bills after scored ones (needs the PIP-1323 column). */
    notEnoughDataLast?: boolean;
    /** Select the flags embed for the card marker. */
    withFlags?: boolean;
    /** Select the sponsor's roster row (party, district, hometown). */
    withSponsor?: boolean;
    /** Bills assigned to or flagged for the chosen expert (the "Either" filter). */
    eitherIds?: string[] | null;
    /** Cancels the request when a newer feed search replaces this one. */
    signal?: AbortSignal;
  }
) {
  const cycle = filters.cycle ?? DEFAULT_LEGISLATIVE_CYCLE;
  const sort = filters.sort ?? "newest";
  const sortByRelevance = isRelevanceSort(sort);
  const sortBy = sortFieldFromOption(sort);
  const ascending = sortAscendingFromOption(sort);
  const positionFilter = filters.position ?? "all";
  const priorityFilter = filters.priority ?? "all";
  const departmentFilter = filters.department ?? [];
  const expertFilter = filters.expert ?? "all";
  const expertRole = filters.expertRole ?? "assigned";
  const watchFilter = Boolean(filters.watch);
  const skippedCommitteeFilter = Boolean(filters.skippedCommittee);
  const tagId = filters.tag && filters.tag !== "all" ? filters.tag : null;

  // Inner-join when filtering by a specific stance, any position, priority, or watch.
  const needsInnerPosition =
    (positionFilter !== "all" && positionFilter !== "unset") ||
    priorityFilter !== "all" ||
    departmentFilter.length > 0 ||
    (expertFilter !== "all" && expertRole === "assigned") ||
    watchFilter;

  let select = selectForMode(mode);
  if (options.withFlags && mode !== "bills-only") {
    select = `${select}, ${FLAG_EMBED}`;
  }
  if (options.withSponsor && mode !== "bills-only") {
    select = `${select}, ${SPONSOR_EMBED}`;
  }
  // PostgREST can only order parents by an embedded column that the embed
  // selects, so the PIP-1323 flag has to be in the select list as well as in
  // the order, or the database answers 42703 and the fallback hides the bug.
  if (options.notEnoughDataLast && sortByRelevance && select.includes("algo_version)")) {
    select = select.replace("algo_version)", "algo_version, not_enough_data)");
  }
  if (needsInnerPosition && mode !== "bills-only") {
    select = select.replace(
      "mcpp_positions(",
      "mcpp_positions!inner("
    );
  }
  // Separate from the position join so a tag filter does not change how
  // position, priority, department, expert, or watch are applied.
  if (tagId) {
    select = `${select}, bill_user_tag_bills!inner(tag_id)`;
  }
  if (expertFilter !== "all" && expertRole === "flagged") {
    select = `${select}, ${FLAG_FILTER_EMBED}`;
  }
  // Separate from the position join, same as tags. One embedded id keeps the
  // payload to a single matching history row per bill.
  if (skippedCommitteeFilter) {
    select = `${select}, bill_status_history!inner(id)`;
  }

  let query = supabase.from("bills").select(select, {
    count: "exact",
  });
  if (options.signal) {
    query = query.abortSignal(options.signal);
  }
  if (!filters.allSessions) {
    query = query.eq("legislative_cycle", cycle);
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

  if (filters.sponsor && filters.sponsor !== "all") {
    // `.filter`, not `.eq`: sponsor_sort is not in the generated types until
    // they are regenerated after its migration.
    query = query.filter("sponsor_sort", "eq", filters.sponsor);
  }

  const committee = committeeMatch(filters.committee ?? "all");
  if (committee?.kind === "none" || filters.committeeTier === "none") {
    query = query.or(NO_COMMITTEE_FILTER);
  } else if (committee?.kind === "ilike") {
    // No wildcards: the whole name, ignoring case (PIP-1535).
    query = query.ilike("committee", committee.pattern);
  }
  if (filters.committeeTier === "named") {
    // Not blank; NULL never matches a pattern either.
    query = query.not("committee", "match", BLANK_COMMITTEE_PATTERN);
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

  // `department=ov.{a,b}` — "has any of these", so a bill with several
  // departments shows under each one picked. The GIN index serves it.
  if (departmentFilter.length > 0) {
    query = query.overlaps("mcpp_positions.department", departmentFilter);
  }

  if (expertFilter !== "all") {
    if (expertRole === "assigned") {
      query = query.eq("mcpp_positions.expert_id", expertFilter);
    } else if (expertRole === "flagged") {
      query = query.eq("flag_filter.expert_id", expertFilter);
    } else {
      // PostgREST cannot OR across two embedded tables, so "Either" is the
      // ids found for the expert by `billIdsForExpert`.
      query = query.in("id", options.eitherIds ?? []);
    }
  }

  if (watchFilter) {
    query = query.eq("mcpp_positions.is_watched", true);
  }

  if (skippedCommitteeFilter) {
    query = query
      .eq("bill_status_history.skipped_committee", true)
      .limit(1, { referencedTable: "bill_status_history" });
  }

  if (tagId) {
    query = query.eq("bill_user_tag_bills.tag_id", tagId);
  }

  const search = options.search;
  if (search?.kind === "bill_type") {
    query = query.eq("bill_type", search.billType);
  } else if (search?.kind === "exact_bill") {
    query = query
      .eq("bill_type", search.billType)
      .eq("bill_number", search.billNumber);
  } else if (search?.kind === "bill_number_exact") {
    query = query.eq("bill_number", search.billNumber);
  } else if (search?.kind === "bill_number_residual") {
    query = query
      .neq("bill_number", search.billNumber)
      .or(keywordOrGroup(search.billNumber));
  } else if (search?.kind === "bill_number") {
    query = query.or(keywordOrGroup(search.billNumber));
  } else if (search?.kind === "sponsor_initial") {
    query = query
      .ilike("sponsor", `${search.initial}%`)
      .ilike("sponsor", `% ${escapeIlike(search.lastName)}`);
  } else if (search?.kind === "keyword") {
    query = query.or(keywordSearchFilter(search.query));
  }

  // Every mode that still selects the relevance embed can order by it.
  if (sortByRelevance && (mode === "full" || mode === "no-requests")) {
    // Order the *parent* bills rows by the embedded to-one score column.
    // (`referencedTable` in .order() only sorts rows inside the embed — a
    // no-op for a one-row embed — which left the feed in UUID order.)
    // Least relevant first puts unscored bills at the top so a missing score
    // is visible. Most relevant first keeps them last: no score is not a
    // high score.
    // In both directions a bill shown as "Not enough data" comes after every
    // scored bill: its score is real but built on too little data (PIP-1323).
    if (options.notEnoughDataLast) {
      query = query.order("bill_relevance_scores(not_enough_data)", {
        ascending: true,
        nullsFirst: sort === "relevance_asc",
      });
    }
    query = query.order("bill_relevance_scores(score)", {
      ascending: sort === "relevance_asc",
      nullsFirst: sort === "relevance_asc",
    });
    // Tie-break equal/missing scores by recency so that tail stays useful.
    query = query.order("last_action_at", {
      ascending: false,
      nullsFirst: false,
    });
  } else if (sort === "sponsor") {
    // Grouped by lawmaker, A–Z; each lawmaker's bills newest first (PIP-1522).
    // sponsor_sort is NULL for a blank sponsor too, so those come last.
    query = query.order("sponsor_sort", { ascending: true, nullsFirst: false });
    query = query.order("last_action_at", { ascending: false, nullsFirst: false });
  } else if (sort === "committee") {
    // Grouped by committee, A–Z as stored; each committee's bills newest
    // first (PIP-1535). The database's collation puts case variants next to
    // each other, and the page heads them as one. Bills with no committee
    // are only newest first: `runFeedQuery` reads them after the rest.
    if (filters.committeeTier !== "none" && filters.committee !== NO_COMMITTEE) {
      query = query.order("committee", { ascending: true, nullsFirst: false });
    }
    query = query.order("last_action_at", { ascending: false, nullsFirst: false });
  } else {
    query = query.order(sortBy, { ascending, nullsFirst: false });
  }

  query = query.order("id", { ascending: true });
  query = query.range(options.range.from, options.range.to);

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

function filtersForMode(
  filters: BillFeedFilters,
  mode: EmbedMode
): BillFeedFilters {
  if (mode !== "bills-only") return filters;
  // Position/priority/department filters can't be applied without the table.
  return {
    ...filters,
    position: "all",
    priority: "all",
    department: [],
    expert: "all",
    watch: false,
  };
}

/**
 * When the database last answered that `bill_relevance_scores.not_enough_data`
 * does not exist (its migration not applied yet). Later pages skip the column
 * for a few minutes, then try again so an open tab picks it up once applied.
 */
let notEnoughDataMissingAt = 0;
const NOT_ENOUGH_DATA_RETRY_MS = 5 * 60 * 1000;

function isMissingNotEnoughDataColumn(error: { message?: string; code?: string } | null) {
  return Boolean(error?.message?.includes("not_enough_data")) && error?.code === "42703";
}

/**
 * When the database last answered that `bill_expert_flags` does not exist.
 * Like `notEnoughDataMissingAt`, later pages skip the flags embed for a few
 * minutes instead of sending a query that is sure to fail first.
 */
let flagsMissingAt = 0;

/**
 * When the database last answered that `sponsor_legislator` (the legislator
 * roster migration) does not exist. Same retry window as the flags embed.
 */
let sponsorLegislatorMissingAt = 0;

/**
 * The roster migration is not applied yet: PostgREST answers PGRST200 ("Could
 * not find a relationship between 'bills' and 'sponsor_legislator'"). The code
 * and the name must both match, so another error still reaches the page.
 */
function isMissingSponsorLegislator(
  error: { message?: string; code?: string } | null
) {
  if (!error) return false;
  return (
    error.code === "PGRST200" &&
    (error.message ?? "").toLowerCase().includes("sponsor_legislator")
  );
}

/**
 * The flags table is not migrated yet: PGRST200 when it is embedded, PGRST205
 * or 42P01 when it is read directly. The code and the table name must both
 * match, so another error that names the table (a permission error, say)
 * still reaches the page.
 */
function isMissingFlagsTable(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const missingCode = error.code === "PGRST200" || isMissingTable(error);
  return missingCode && (error.message ?? "").toLowerCase().includes("bill_expert_flags");
}

/**
 * "Either" sends its bill ids in the URL (`id=in.(…)`, about 37 characters a
 * bill). Past this many the URL nears common proxy limits, so the filter says
 * so instead of failing with a 414.
 */
const EITHER_MAX_IDS = 200;

export const EITHER_TOO_MANY =
  "This expert has too many bills to show Assigned or flagged at once. Pick one session, or choose Assigned or Flagged.";

/**
 * Every bill the expert is assigned to or flagged on, in one session (or all
 * of them for "All sessions"), so the id list stays as short as the feed.
 */
async function billIdsForExpert(
  expertId: string,
  cycle: string | null
): Promise<string[]> {
  const [assigned, flagged] = await Promise.all(
    (["mcpp_positions", "bill_expert_flags"] as const).map((table) =>
      cycle
        ? supabase
            .from(table)
            .select("bill_id, bills!inner(legislative_cycle)")
            .eq("expert_id", expertId)
            .eq("bills.legislative_cycle", cycle)
        : supabase.from(table).select("bill_id").eq("expert_id", expertId)
    )
  );
  if (assigned.error) throw assigned.error;
  // Before the PIP-1397 migration nobody is flagged, so "Either" is the
  // assigned bills alone.
  if (flagged.error && isMissingFlagsTable(flagged.error)) {
    flagsMissingAt = Date.now();
  } else if (flagged.error) {
    throw flagged.error;
  }
  const rows = [...(assigned.data ?? []), ...(flagged.data ?? [])] as unknown as {
    bill_id: string;
  }[];
  const ids = [...new Set(rows.map((row) => row.bill_id))];
  if (ids.length > EITHER_MAX_IDS) throw new Error(EITHER_TOO_MANY);
  return ids;
}

/** Resolves the "Either" ids once per filter state; see `useBills`. */
type EitherIdsResolver = (expertId: string, cycle: string | null) => Promise<string[]>;

/** Postgres cancels the feed query at the API statement timeout (57014). */
export function isBillFeedTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  const message =
    "message" in error ? String((error as { message?: unknown }).message ?? "") : "";
  return code === "57014" || message.toLowerCase().includes("statement timeout");
}

function isAbortError(error: { message?: string } | null, signal?: AbortSignal) {
  if (signal?.aborted) return true;
  return (error?.message ?? "").toLowerCase().includes("abort");
}

async function runBillsQuery(
  filters: BillFeedFilters,
  mode: EmbedMode,
  options: {
    range: QueryRange;
    search: SearchApply | null;
    resolveEitherIds: EitherIdsResolver;
    signal?: AbortSignal;
  }
) {
  let currentMode = mode;
  let currentFilters = filtersForMode(filters, currentMode);
  const expertChosen = Boolean(filters.expert && filters.expert !== "all");
  const flaggedOnly = expertChosen && filters.expertRole === "flagged";
  // Without the flags table nobody is flagged (the migration's own rule), so
  // the Flagged filter matches no bills rather than failing.
  const noFlaggedBills = { mode: currentMode, data: [] as DbBill[], count: 0 };
  const eitherIds =
    expertChosen && filters.expertRole === "either"
      ? await options.resolveEitherIds(
          filters.expert as string,
          filters.allSessions ? null : (filters.cycle ?? DEFAULT_LEGISLATIVE_CYCLE)
        )
      : null;
  const flagsKnownMissing = Date.now() - flagsMissingAt <= NOT_ENOUGH_DATA_RETRY_MS;
  if (flaggedOnly && flagsKnownMissing) return noFlaggedBills;
  let withFlags = !flagsKnownMissing;
  let withSponsor =
    Date.now() - sponsorLegislatorMissingAt > NOT_ENOUGH_DATA_RETRY_MS;
  const run = () =>
    buildBillsQuery(currentFilters, currentMode, {
      range: options.range,
      search: options.search,
      notEnoughDataLast: Date.now() - notEnoughDataMissingAt > NOT_ENOUGH_DATA_RETRY_MS,
      withFlags,
      withSponsor,
      eitherIds,
      signal: options.signal,
    });
  let result = await run();

  // An aborted search must not fall through into another query.
  if (isAbortError(result.error, options.signal)) {
    throw result.error ?? new DOMException("The operation was aborted.", "AbortError");
  }

  // Checked before the embed fallbacks below: a missing flags table is also
  // PGRST200, and those would otherwise drop the relevance embed instead.
  if (result.error && isMissingFlagsTable(result.error)) {
    flagsMissingAt = Date.now();
    if (flaggedOnly) return noFlaggedBills;
    withFlags = false;
    result = await run();
  }

  // Also PGRST200, so checked before the embed fallbacks below, which would
  // otherwise drop the relevance, request, and position embeds instead.
  if (result.error && withSponsor && isMissingSponsorLegislator(result.error)) {
    sponsorLegislatorMissingAt = Date.now();
    withSponsor = false;
    result = await run();
  }

  // A missing tag relationship is also PGRST200. The embed fallbacks below
  // treat every PGRST200 as a missing relevance/request/position table and
  // would otherwise drop those embeds, then succeed with the tag filter gone.
  if (
    result.error &&
    filters.tag &&
    filters.tag !== "all" &&
    (result.error.message ?? "").toLowerCase().includes("bill_user_tag_bills")
  ) {
    throw new Error(
      "Tag filter is unavailable until personal bill tags are migrated."
    );
  }

  if (result.error && filters.skippedCommittee) {
    const msg = (result.error.message ?? "").toLowerCase();
    if (msg.includes("bill_status_history") || msg.includes("skipped_committee")) {
      throw new Error(
        "Skipped committee filter is unavailable until the latest Bill Tracker migration is applied."
      );
    }
  }

  // Checked first: the error names bill_relevance_scores, and the embed
  // fallback below would otherwise drop every relevance badge.
  if (result.error && isMissingNotEnoughDataColumn(result.error)) {
    notEnoughDataMissingAt = Date.now();
    result = await run();
  }

  if (result.error && isMissingEmbed(result.error, "bill_relevance_scores")) {
    currentMode = "no-relevance";
    currentFilters = filtersForMode(filters, currentMode);
    result = await run();
  }

  if (result.error && isMissingEmbed(result.error, "bill_expert_requests")) {
    currentMode = "no-requests";
    currentFilters = filtersForMode(filters, currentMode);
    result = await run();
  }

  if (result.error && isMissingEmbed(result.error, "mcpp_positions")) {
    currentMode = "bills-only";
    currentFilters = filtersForMode(filters, currentMode);
    result = await run();
  }

  if (result.error) throw result.error;

  return {
    mode: currentMode,
    data: (result.data ?? []) as unknown as DbBill[],
    count: result.count ?? 0,
  };
}

/** PostgREST's answer to an offset past the last matching row. */
function isPastLastRow(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && (error as { code?: unknown }).code === "PGRST103");
}

/**
 * One page of the feed. The Committee sort over every committee reads named
 * committees first, then every bill with none, NULL or blank together and
 * newest first (PIP-1535): the database sorts a blank name before every
 * other and NULL after, so ordering on the column alone would split them.
 * The two parts are paged as one list, as a bill-number search pages its
 * exact matches and the rest.
 */
async function runFeedQuery(
  filters: BillFeedFilters,
  mode: EmbedMode,
  options: Parameters<typeof runBillsQuery>[2]
) {
  if (filters.sort !== "committee" || (filters.committee ?? "all") !== "all") {
    return runBillsQuery(filters, mode, options);
  }
  const { from, to } = options.range;
  const namedFilters: BillFeedFilters = { ...filters, committeeTier: "named" };
  const named = await runBillsQuery(namedFilters, mode, options).catch((error) => {
    if (!isPastLastRow(error)) throw error;
    // This page is past every named committee: only their count is needed.
    return runBillsQuery(namedFilters, mode, { ...options, range: { from: 0, to: -1 } });
  });
  const noneFrom = Math.max(0, from - named.count);
  const noneTo = to - named.count;
  const none = await runBillsQuery({ ...filters, committeeTier: "none" }, named.mode, {
    ...options,
    // Still within the named committees: only the count, for the total.
    range: noneTo >= noneFrom ? { from: noneFrom, to: noneTo } : { from: 0, to: -1 },
  });
  return {
    mode: none.mode,
    data: [...named.data, ...none.data],
    count: named.count + none.count,
  };
}

function mapPageBills(rows: DbBill[], positionFilter: PositionFilter | undefined) {
  let bills = rows.map(mapDbBillToFeedBill);
  // "No position" / unset: bills with null position or no mcpp_positions row.
  // PostgREST can't express NOT EXISTS cleanly; filter client-side on the page.
  if (positionFilter === "unset") {
    bills = bills.filter((b) => b.position == null);
  }
  return bills;
}

async function fetchRankedBillNumberPage(
  filters: BillFeedFilters,
  page: number,
  billNumber: string,
  resolveEitherIds: EitherIdsResolver,
  signal?: AbortSignal
) {
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const requested = billNumberPageWindow(page, pageSize, 0);

  const exact = await runFeedQuery(filters, "full", {
    range: requested.exactRange,
    search: { kind: "bill_number_exact", billNumber },
    resolveEitherIds,
    signal,
  });

  // The exact query is already this page's window. PostgREST still returns
  // the full exact count, which is what places the residual tier.
  const window = billNumberPageWindow(page, pageSize, exact.count);
  const residual = await runFeedQuery(filters, exact.mode, {
    range:
      window.residualNeed > 0
        ? { from: window.residualFrom, to: window.residualTo }
        : { from: 0, to: 0 },
    search: { kind: "bill_number_residual", billNumber },
    resolveEitherIds,
    signal,
  });

  const residualRows = window.residualNeed > 0 ? residual.data : [];
  const rows = [...exact.data, ...residualRows];

  return {
    bills: mapPageBills(rows, filters.position),
    totalCount: exact.count + residual.count,
    page,
    pageSize,
  };
}

async function fetchBillsPage(
  filters: BillFeedFilters,
  page: number,
  resolveEitherIds: EitherIdsResolver,
  signal?: AbortSignal
) {
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const parsed = parseBillSearch(filters.search);

  if (parsed?.kind === "bill_number") {
    return fetchRankedBillNumberPage(
      filters,
      page,
      parsed.billNumber,
      resolveEitherIds,
      signal
    );
  }

  const from = page * pageSize;
  const to = from + pageSize - 1;
  const result = await runFeedQuery(filters, "full", {
    range: { from, to },
    search: parsed,
    resolveEitherIds,
    signal,
  });

  return {
    bills: mapPageBills(result.data, filters.position),
    totalCount: result.count,
    page,
    pageSize,
  };
}

export function useBills(
  filters: BillFeedFilters,
  options: { enabled?: boolean } = {}
) {
  const pageSize = filters.pageSize ?? BILLS_PAGE_SIZE;
  const queryClient = useQueryClient();
  // Cached under the feed key, so every page and both bill-number passes share
  // one lookup, and a flag or assignment (which invalidates ["bills", "feed"])
  // makes the next page look again.
  const resolveEitherIds: EitherIdsResolver = (expertId, cycle) =>
    queryClient.fetchQuery({
      queryKey: ["bills", "feed", "either-ids", expertId, cycle],
      queryFn: () => billIdsForExpert(expertId, cycle),
      staleTime: 60_000,
    });

  return useInfiniteQuery({
    queryKey: billsFeedKey(filters),
    enabled: options.enabled ?? true,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      fetchBillsPage(filters, pageParam, resolveEitherIds, signal),
    // A timeout is not transient, and too many "Either" bills will not
    // change on a retry. One retry for anything else, then stop, so a slow
    // search cannot hold the database through three more attempts.
    retry: (failureCount, error) =>
      failureCount < 1 &&
      error.message !== EITHER_TOO_MANY &&
      !isBillFeedTimeout(error) &&
      !isAbortError(error),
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

export function useBillFeedStats(
  cycle: string = DEFAULT_LEGISLATIVE_CYCLE,
  options: { enabled?: boolean } = {}
) {
  return useQuery({
    queryKey: ["bills", "stats", cycle],
    enabled: options.enabled ?? true,
    queryFn: async (): Promise<BillFeedStats> => {
      const [trackedRes, positionedRes, highPriorityRes] = await Promise.all([
        supabase
          .from("bills")
          .select("id", { count: "exact", head: true })
          .eq("legislative_cycle", cycle),
        supabase
          .from("bills")
          .select("id, mcpp_positions!inner(id)", {
            count: "exact",
            head: true,
          })
          .eq("legislative_cycle", cycle)
          .not("mcpp_positions.position", "is", null),
        supabase
          .from("bills")
          .select("id, mcpp_positions!inner(id)", {
            count: "exact",
            head: true,
          })
          .eq("legislative_cycle", cycle)
          .eq("mcpp_positions.priority", "high"),
      ]);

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

/**
 * Every Official Category (`impact_areas`) for the filter (PIP-1521): the
 * session's, or every session's while "Search all sessions" is on. A session
 * has ~1,000 categories, many on one bill only (a sample of 500 bills left
 * out more than half); all sessions have ~9,800. The database function
 * returns them in one request.
 */
export function useBillImpactAreas(
  cycle: string = DEFAULT_LEGISLATIVE_CYCLE,
  options: { allSessions?: boolean; enabled?: boolean } = {}
) {
  const allSessions = options.allSessions ?? false;
  return useQuery({
    queryKey: ["bills", "impact-areas", allSessions ? "all" : cycle],
    enabled: options.enabled ?? true,
    queryFn: async ({ signal }): Promise<string[]> => {
      // Untyped client: the function is not in the generated types until
      // they are regenerated after its migration.
      const { data, error } = await untypedSupabase
        .rpc("bill_official_categories", { p_cycle: allSessions ? null : cycle })
        .abortSignal(signal);
      if (error) throw error;
      return sortOfficialCategories((data as string[] | null) ?? []);
    },
    staleTime: 300_000,
  });
}

/**
 * Every lawmaker who sponsored a bill, with how many, for the Sponsor filter
 * (PIP-1522): the session's (~150), or every session's (~1,050) while
 * "Search all sessions" is on, in one request.
 */
export function useBillSponsors(
  cycle: string = DEFAULT_LEGISLATIVE_CYCLE,
  options: { allSessions?: boolean; enabled?: boolean } = {}
) {
  const allSessions = options.allSessions ?? false;
  return useQuery({
    queryKey: ["bills", "sponsors", allSessions ? "all" : cycle],
    enabled: options.enabled ?? true,
    queryFn: async ({ signal }): Promise<BillSponsor[]> => {
      // Untyped client, as for the categories above.
      const { data, error } = await untypedSupabase
        .rpc("bill_sponsors", { p_cycle: allSessions ? null : cycle })
        .abortSignal(signal);
      if (error) throw error;
      return listedSponsors((data as BillSponsor[] | null) ?? []);
    },
    staleTime: 300_000,
  });
}

/** Requests sent at once while reading every session's committees. */
const COMMITTEE_PAGE_CONCURRENCY = 6;

/**
 * Every bill's committee in the session (or all sessions), and how many have
 * none. There is no database function for this (the ticket adds no
 * migration), so it reads the one column a page at a time: four pages for a
 * session, about 70 for all of them, sent a few at a time.
 */
async function fetchBillCommittees(cycle: string | null, signal: AbortSignal): Promise<BillCommitteeList> {
  // Only the first page asks for the total: a count is a scan of its own.
  const names = (from: number, to: number) => {
    let query = supabase
      .from("bills")
      .select("committee", from === 0 ? { count: "exact" } : undefined)
      .not("committee", "is", null);
    if (cycle) query = query.eq("legislative_cycle", cycle);
    // A fixed order, so the pages neither overlap nor skip rows.
    return query.order("id", { ascending: true }).range(from, to).abortSignal(signal);
  };
  let noneQuery = supabase
    .from("bills")
    .select("id", { count: "exact", head: true })
    .or(NO_COMMITTEE_FILTER);
  if (cycle) noneQuery = noneQuery.eq("legislative_cycle", cycle);

  const [first, none] = await Promise.all([names(0, 999), noneQuery.abortSignal(signal)]);
  if (first.error) throw first.error;
  if (none.error) throw none.error;

  const rows = [...(first.data ?? [])];
  // The first page's length is the server's row cap, whatever it is set to.
  // One read gives both, so an empty page with a count cannot happen; if it
  // ever did, the requested size still reads the rest.
  const ranges = remainingPageRanges(first.count ?? rows.length, rows.length || 1000);
  for (let i = 0; i < ranges.length; i += COMMITTEE_PAGE_CONCURRENCY) {
    const pages = await Promise.all(
      ranges.slice(i, i + COMMITTEE_PAGE_CONCURRENCY).map(({ from, to }) => names(from, to))
    );
    for (const page of pages) {
      if (page.error) throw page.error;
      rows.push(...(page.data ?? []));
    }
  }

  return {
    committees: listedCommittees(rows.map((row) => row.committee ?? "")),
    noCommittee: none.count ?? 0,
  };
}

/**
 * Every committee bills were referred to, with how many, for the Committee
 * filter (PIP-1535): the session's (~36), or every session's (~530, OCR'd
 * 1990s names among them) while "Search all sessions" is on. Read only once
 * the filter is wanted, and kept for five minutes.
 */
export function useBillCommittees(
  cycle: string = DEFAULT_LEGISLATIVE_CYCLE,
  options: { allSessions?: boolean; enabled?: boolean } = {}
) {
  const allSessions = options.allSessions ?? false;
  return useQuery({
    queryKey: ["bills", "committees", allSessions ? "all" : cycle],
    enabled: options.enabled ?? true,
    queryFn: ({ signal }) => fetchBillCommittees(allSessions ? null : cycle, signal),
    // A retry reads every page again (about 70 for all sessions), so one is
    // enough; the list's Try again is there after that.
    retry: 1,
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

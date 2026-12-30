import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FileText, Loader2, Circle, SlidersHorizontal } from "lucide-react";

import { AskJackPanel } from "@/components/ask-jack/AskJackPanel";
import { useAskJack, useAskJackPage } from "@/contexts/AskJackContext";
import { MAX_VISIBLE_BILLS, filterSummary } from "@/lib/askJack";
import { cn } from "@/lib/utils";
import { BillCard } from "@/components/feed/BillCard";
import { BillSearchBar } from "@/components/feed/BillSearchBar";
import { BillDetailSheet } from "@/components/feed/BillDetailSheet";
import { CommitteeFilter } from "@/components/feed/CommitteeFilter";
import { FeedFilterSidebar } from "@/components/feed/FeedFilterSidebar";
import { FeedHeader } from "@/components/feed/FeedHeader";
import { FeedSavedViews } from "@/components/feed/FeedSavedViews";
import { SponsorFilter } from "@/components/feed/SponsorFilter";
import { SponsorLink } from "@/components/feed/SponsorLink";
import {
  SessionStatsStrip,
  type SessionStatKey,
} from "@/components/feed/SessionStatsStrip";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  BILL_STATUS_OPTIONS,
  CHAMBERS,
  DEFAULT_LEGISLATIVE_CYCLE,
  EXPERT_FILTER_ME,
  EXPERT_FILTER_ROLES,
  POSITION_OPTIONS,
  PRIORITY_OPTIONS,
  formatDepartmentParam,
  groupDateKey,
  parseDepartmentParam,
  type BillChamber,
  type BillPriority,
  type BillSortOption,
  type BillStatusDb,
  type DepartmentFilter,
  type ExpertFilter,
  type ExpertFilterRole,
  type PositionFilter,
} from "@/data/bills";
import {
  EITHER_TOO_MANY,
  isBillFeedTimeout,
  useBillFeedStats,
  useBills,
  useLegislativeCycles,
} from "@/hooks/useBills";
import { useBillFeedPersistence } from "@/hooks/useBillFeedPersistence";
import { useBillFeedViews } from "@/hooks/useBillFeedViews";
import { useBillDetailExpanded } from "@/hooks/useBillDetailExpanded";
import { isLinkableSponsor, parseSponsorParam, sharedSponsorRoster } from "@/lib/billSponsors";
import { NO_COMMITTEE_LABEL, groupByCommittee, parseCommitteeParam } from "@/lib/billCommittees";
import { useDepartments } from "@/hooks/useDepartments";
import { BILL_EXPANDED_PARAM } from "@/lib/billDetailView";
import { useBillTagsForBills, useUserBillTags } from "@/hooks/useBillUserTags";
import { useAuth } from "@/contexts/AuthContext";
import { useExperts } from "@/hooks/useExperts";
import { useTieBarPackages } from "@/hooks/useTieBarPackages";
import {
  FEED_QUERY_KEYS,
  FEED_FILTER_KEYS,
  FEED_SIDEBAR_KEYS,
  FEED_TOOLBAR_KEYS,
  applyFeedQuery,
  canonicalFeedQuery,
} from "@/lib/billFeedQuery";
import { useNewUI } from "@/hooks/useNewUI";
import NewFeedPage from "@/pages/new-ui/FeedPage";

const POSITION_VALUES = new Set<string>([
  "all",
  "unset",
  "positioned",
  ...POSITION_OPTIONS.map((o) => o.value),
]);
const PRIORITY_VALUES = new Set<string>([
  "all",
  ...PRIORITY_OPTIONS.map((o) => o.value),
]);
const CHAMBER_VALUES = new Set<string>(["all", ...CHAMBERS]);
const SORT_VALUES = new Set<BillSortOption>([
  "newest",
  "oldest",
  "introduced_date",
  "relevance_desc",
  "relevance_asc",
  "sponsor",
  "committee",
]);
/** Clears every param that narrows the feed (`FEED_FILTER_KEYS`), except `keep`. */
function clearFeedFilters(params: URLSearchParams, keep: readonly string[] = []) {
  for (const key of FEED_FILTER_KEYS) {
    if (!keep.includes(key)) params.delete(key);
  }
}

const STATUS_VALUES = new Set<string>([
  "all",
  ...BILL_STATUS_OPTIONS.map((o) => o.value),
]);
function parsePosition(value: string | null): PositionFilter {
  if (value && POSITION_VALUES.has(value)) return value as PositionFilter;
  return "all";
}

function parsePriority(value: string | null): BillPriority | "all" {
  if (value && PRIORITY_VALUES.has(value)) return value as BillPriority | "all";
  return "all";
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Matches no bill: the "Me" filter for a login that is not on the roster. */
const NO_EXPERT_ID = "00000000-0000-0000-0000-000000000000";

function parseExpert(value: string | null): ExpertFilter {
  if (value === EXPERT_FILTER_ME) return value;
  if (value && UUID_RE.test(value)) return value;
  return "all";
}

function parseExpertRole(value: string | null): ExpertFilterRole {
  return EXPERT_FILTER_ROLES.some((role) => role.value === value)
    ? (value as ExpertFilterRole)
    : "assigned";
}

function parseChamber(value: string | null): BillChamber | "all" {
  if (value && CHAMBER_VALUES.has(value)) return value as BillChamber | "all";
  return "all";
}

function parseSort(value: string | null): BillSortOption {
  // Pre-PIP-1038 links used ?sort=relevance; treat as "most relevant first".
  if (value === "relevance") return "relevance_desc";
  if (value && SORT_VALUES.has(value as BillSortOption)) {
    return value as BillSortOption;
  }
  return "newest";
}

function parseStatus(value: string | null): BillStatusDb | "all" {
  if (value && STATUS_VALUES.has(value)) return value as BillStatusDb | "all";
  return "all";
}

function parseTag(value: string | null): string {
  if (value && UUID_RE.test(value)) return value;
  return "all";
}

function setOrDelete(
  params: URLSearchParams,
  key: string,
  value: string,
  defaultValue = "all"
) {
  if (!value || value === defaultValue) params.delete(key);
  else params.set(key, value);
}

function CurrentFeedPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const cycle = searchParams.get("cycle") || DEFAULT_LEGISLATIVE_CYCLE;
  const positionFilter = parsePosition(searchParams.get("position"));
  const priorityFilter = parsePriority(searchParams.get("priority"));
  const departmentParam = searchParams.get("department");
  const {
    departments: departmentList,
    isSettled: departmentsSettled,
    isError: departmentsFailed,
  } = useDepartments();
  // Memoized: it is a dependency of `filters`, and a new array every render
  // would make that a new object every render. Admins add and remove
  // departments (PIP-1523), so a link or saved view can name one that no
  // longer exists: it is ignored, as an unknown value always was.
  // When the list cannot be read, the link's departments are kept as they are
  // rather than dropped against the built-in nine.
  const departmentFilter = useMemo(() => {
    const parsed = parseDepartmentParam(departmentParam);
    if (departmentsFailed) return parsed;
    const known = new Set(departmentList.map((department) => department.slug));
    return parsed.filter((slug) => known.has(slug));
  }, [departmentParam, departmentList, departmentsFailed]);
  const expertFilter = parseExpert(searchParams.get("expert"));
  const expertRole = parseExpertRole(searchParams.get("expert_role"));
  const chamberFilter = parseChamber(searchParams.get("chamber"));
  const watchFilter = searchParams.get("watch") === "1";
  const skippedCommitteeFilter = searchParams.get("skipped_committee") === "1";
  const tagFilter = parseTag(searchParams.get("tag"));
  const statusFilter = parseStatus(searchParams.get("status"));
  const impactFilter = searchParams.get("impact") || "all";
  const sponsorFilter = parseSponsorParam(searchParams.get("sponsor"));
  const committeeFilter = parseCommitteeParam(searchParams.get("committee"));
  const sort = parseSort(searchParams.get("sort"));
  const debouncedSearch = (searchParams.get("q") || "").trim();
  const allSessions = searchParams.get("all_sessions") === "1";
  const billIdFromUrl = searchParams.get("bill_id");
  const expandedInUrl = searchParams.get(BILL_EXPANDED_PARAM) === "1";
  const [expandedChosen, setExpandedChosen] = useBillDetailExpanded();

  const [searchQuery, setSearchQuery] = useState(debouncedSearch);
  const [selectedBillId, setSelectedBillId] = useState<string | null>(
    billIdFromUrl
  );
  const [detailOpen, setDetailOpen] = useState(Boolean(billIdFromUrl));

  useEffect(() => {
    setSearchQuery(debouncedSearch);
  }, [debouncedSearch]);

  const updateParams = useCallback(
    (mutate: (params: URLSearchParams) => void) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  // Restores the last filters/sort when the feed opens bare, and saves changes.
  const feedReady = useBillFeedPersistence(searchParams, updateParams);

  // "Me" is the roster expert whose email is the login, the same join My Bills
  // uses. A login that is not on the roster matches nothing.
  const { user } = useAuth();
  const {
    data: experts = [],
    isLoading: expertsLoading,
    isSuccess: expertsLoaded,
    isError: rosterFailed,
  } = useExperts();
  const myExpertId = useMemo(() => {
    const email = user?.email?.trim().toLowerCase();
    if (!email) return null;
    return experts.find((expert) => expert.email.toLowerCase() === email)?.id ?? null;
  }, [experts, user?.email]);
  const queryExpert =
    expertFilter === EXPERT_FILTER_ME ? (myExpertId ?? NO_EXPERT_ID) : expertFilter;
  const { data: savedViews = [] } = useBillFeedViews();
  const currentQuery = canonicalFeedQuery(searchParams);
  const defaultQuery = canonicalFeedQuery(
    savedViews.find((view) => view.isDefault)?.query ?? ""
  );

  // Deep-link: ?bill_id=<uuid> opens the detail sheet (detail hook fetches by id).
  useEffect(() => {
    if (billIdFromUrl) {
      setSelectedBillId(billIdFromUrl);
      setDetailOpen(true);
    } else {
      setDetailOpen(false);
    }
  }, [billIdFromUrl]);

  // A link can ask for the larger view, and so can the user's last choice. The
  // URL follows, so a reload keeps the view and nothing is left behind when the
  // bill closes. The address also carries this user's filters; the sheet's Copy
  // link is the clean one to share. It waits for the feed: a second URL change
  // in the same tick as the filter restore would overwrite it.
  const detailExpanded = expandedInUrl || expandedChosen;
  const expandedParamPresent = searchParams.has(BILL_EXPANDED_PARAM);
  useEffect(() => {
    if (!feedReady) return;
    const shouldBeInUrl = Boolean(billIdFromUrl) && detailExpanded;
    if (shouldBeInUrl === expandedInUrl && (shouldBeInUrl || !expandedParamPresent)) return;
    updateParams((params) => {
      if (shouldBeInUrl) params.set(BILL_EXPANDED_PARAM, "1");
      else params.delete(BILL_EXPANDED_PARAM);
    });
  }, [feedReady, billIdFromUrl, detailExpanded, expandedInUrl, expandedParamPresent, updateParams]);

  const { data: legislativeCycles = [] } = useLegislativeCycles();

  const sessionOptions = useMemo(() => {
    const byCycle = new Map(
      legislativeCycles.map((option) => [option.cycle, option] as const)
    );
    if (!byCycle.has(cycle)) {
      byCycle.set(cycle, { cycle, billCount: 0 });
    }
    return Array.from(byCycle.values()).sort((a, b) =>
      b.cycle.localeCompare(a.cycle)
    );
  }, [legislativeCycles, cycle]);

  const filters = useMemo(
    () => ({
      cycle,
      chamber: chamberFilter,
      status: statusFilter,
      impactArea: impactFilter,
      position: positionFilter,
      priority: priorityFilter,
      department: departmentFilter,
      expert: queryExpert,
      expertRole,
      watch: watchFilter,
      skippedCommittee: skippedCommitteeFilter,
      tag: tagFilter,
      sponsor: sponsorFilter,
      committee: committeeFilter,
      search: debouncedSearch,
      allSessions,
      sort,
    }),
    [
      cycle,
      chamberFilter,
      statusFilter,
      impactFilter,
      positionFilter,
      priorityFilter,
      departmentFilter,
      queryExpert,
      expertRole,
      watchFilter,
      skippedCommitteeFilter,
      tagFilter,
      sponsorFilter,
      committeeFilter,
      debouncedSearch,
      allSessions,
      sort,
    ]
  );

  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    error,
  } = useBills(filters, {
    // "Me" cannot be resolved until the roster has loaded, nor a department
    // filter checked until the department list has.
    enabled:
      feedReady &&
      !(expertFilter === EXPERT_FILTER_ME && expertsLoading) &&
      (!departmentParam || departmentsSettled),
  });
  // Held back with the list: a restore can change the cycle these depend on.
  const { data: stats, isLoading: statsLoading } = useBillFeedStats(cycle, {
    enabled: feedReady,
  });
  const { data: userTags = [] } = useUserBillTags();

  const bills = data?.bills ?? [];
  const totalCount = data?.totalCount ?? 0;
  const loadedCount = data?.loadedCount ?? bills.length;
  const { data: tagsByBill = {} } = useBillTagsForBills(bills.map((bill) => bill.id));
  const tieBarPackages = useTieBarPackages(bills.map((bill) => bill.legislativeCycle));

  // Headed by date for the date sorts, by lawmaker for the sponsor sort, by
  // committee for the committee sort.
  const groupedBills = useMemo(() => {
    if (sort === "committee") {
      return {
        by: "committee" as const,
        groups: groupByCommittee(bills).map((group) => ({
          key: group.key,
          heading: group.name,
          bills: group.bills,
          roster: null,
        })),
      };
    }
    const bySponsor = sort === "sponsor";
    if (sort !== "newest" && sort !== "oldest" && !bySponsor) return null;
    const groups = new Map<string, typeof bills>();
    const noSponsor: typeof bills = [];
    for (const bill of bills) {
      if (bySponsor && !bill.sponsorName) {
        noSponsor.push(bill);
        continue;
      }
      const key = bySponsor ? bill.sponsorName! : groupDateKey(bill.lastActionAt);
      let group = groups.get(key);
      if (!group) groups.set(key, (group = []));
      group.push(bill);
    }
    const entries = [...groups.entries()];
    // Bills with no sponsor come last, whatever order the database gave them.
    // The empty key is never a name; its heading reads "No sponsor".
    if (noSponsor.length > 0) entries.push(["", noSponsor]);
    return {
      by: bySponsor ? ("sponsor" as const) : ("date" as const),
      groups: entries.map(([key, groupBills]) => ({
        key,
        heading: key,
        bills: groupBills,
        // Party, district and hometown after a lawmaker's heading (PIP-1564).
        // Not across sessions, where a later page can bring a bill from
        // another session; each card shows its own. The group's own sessions
        // are checked too: just after Search all sessions is turned off, the
        // rows on screen are still from every session.
        roster: bySponsor && !allSessions ? sharedSponsorRoster(groupBills) : null,
      })),
    };
  }, [bills, sort, allSessions]);

  const { isOpen: askJackOpen } = useAskJack();
  // An open bill has the chat inside its own window.
  const askJackDocked = askJackOpen && !detailOpen;
  const optionLabel = (options: readonly { value: string; label: string }[], value: string) =>
    options.find((option) => option.value === value)?.label ?? value;
  const onScreen = groupedBills ? groupedBills.groups.flatMap((group) => group.bills) : bills;
  useAskJackPage(
    "bill_list",
    isLoading || !feedReady || error
      ? null
      : {
          label: "Bill list",
          item: {
            kind: "bill_list",
            filters: filterSummary([
              ["Session", allSessions ? "all sessions" : cycle],
              ["Search", debouncedSearch],
              ["Chamber", chamberFilter !== "all" && chamberFilter],
              ["Status", statusFilter !== "all" && optionLabel(BILL_STATUS_OPTIONS, statusFilter)],
              ["Category", impactFilter !== "all" && impactFilter],
              [
                "Position",
                positionFilter === "unset"
                  ? "not set"
                  : positionFilter === "positioned"
                    ? "any position set"
                    : positionFilter !== "all" && optionLabel(POSITION_OPTIONS, positionFilter),
              ],
              ["Priority", priorityFilter !== "all" && optionLabel(PRIORITY_OPTIONS, priorityFilter)],
              ["Department", departmentFilter.join(", ")],
              [
                "Expert",
                expertFilter === EXPERT_FILTER_ME
                  ? "me"
                  : expertFilter !== "all" &&
                    experts
                      .filter((expert) => expert.id === expertFilter)
                      .map((expert) => `${expert.first_name} ${expert.last_name}`)[0],
              ],
              ["Watched only", watchFilter && "yes"],
              ["Skipped committee", skippedCommitteeFilter && "yes"],
              ["Personal tag", tagFilter !== "all" && userTags.find((tag) => tag.id === tagFilter)?.name],
              ["Sponsor", sponsorFilter !== "all" && sponsorFilter],
              ["Committee", committeeFilter !== "all" && committeeFilter],
              ["Sorted by", sort],
            ]),
            total: totalCount,
            visible_ids: onScreen.slice(0, MAX_VISIBLE_BILLS).map((bill) => bill.id),
          },
        }
  );

  const handleSearchSubmit = (query: string) => {
    const q = query.trim();
    updateParams((params) => {
      if (q) params.set("q", q);
      else params.delete("q");
    });
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    updateParams((params) => params.delete("q"));
  };

  const handleOpenBill = (billId: string) => {
    setSelectedBillId(billId);
    setDetailOpen(true);
    updateParams((params) => {
      params.set("bill_id", billId);
    });
  };

  const handleDetailOpenChange = (open: boolean) => {
    if (!open) {
      updateParams((params) => {
        params.delete("bill_id");
      });
      setDetailOpen(false);
      return;
    }
    setDetailOpen(true);
  };

  // A sponsor's name, on a card or in bill detail: all of that lawmaker's
  // bills (PIP-1522), so whatever else narrowed the feed is cleared; Search
  // all sessions and the sort stay. The session is the bill's own, as the link
  // from outside the feed does. One URL update, so closing the bill cannot
  // undo the filter.
  const handleSponsorSelect = (name: string, billCycle?: string) => {
    // Dropping `q` is enough: the search box re-syncs from it.
    updateParams((params) => {
      clearFeedFilters(params, ["all_sessions"]);
      params.delete("q");
      if (!allSessions && billCycle && billCycle !== cycle) {
        if (billCycle === DEFAULT_LEGISLATIVE_CYCLE) params.delete("cycle");
        else params.set("cycle", billCycle);
      }
      params.set("sponsor", name);
      params.delete("bill_id");
    });
    setDetailOpen(false);
    setSelectedBillId(null);
  };

  const handleExpandedChange = (expanded: boolean) => {
    setExpandedChosen(expanded);
    // The URL effect adds it; dropping it here keeps a link's view from holding on.
    if (!expanded) updateParams((params) => params.delete(BILL_EXPANDED_PARAM));
  };

  const handleCycleChange = (nextCycle: string) => {
    updateParams((params) => {
      if (nextCycle === DEFAULT_LEGISLATIVE_CYCLE) params.delete("cycle");
      else params.set("cycle", nextCycle);
      // Categories, sponsors and committees are listed per session.
      params.delete("impact");
      params.delete("sponsor");
      params.delete("committee");
      params.delete("bill_id");
    });
    setDetailOpen(false);
    setSelectedBillId(null);
  };

  // With a default view, "clear" means "back to the default", so both clear
  // buttons reset everything and show only while the feed differs from it.
  const hasDefaultView = defaultQuery !== "";
  const differsFromDefault = currentQuery !== defaultQuery;

  const sidebarHasActiveFilters = hasDefaultView
    ? differsFromDefault
    : positionFilter !== "all" ||
      priorityFilter !== "all" ||
      departmentFilter.length > 0 ||
      expertFilter !== "all" ||
      chamberFilter !== "all" ||
      watchFilter ||
      skippedCommitteeFilter ||
      tagFilter !== "all" ||
      impactFilter !== "all" ||
      allSessions;

  const toolbarHasActiveFilters = hasDefaultView
    ? differsFromDefault
    : sponsorFilter !== "all" ||
      committeeFilter !== "all" ||
      statusFilter !== "all" ||
      sort !== "newest";

  const clearSidebarFilters = () => {
    // Without a default view this clears only the sidebar; search stays.
    if (hasDefaultView) {
      setSearchQuery(new URLSearchParams(defaultQuery).get("q") ?? "");
    }
    updateParams((params) => {
      params.delete("visibility");
      applyFeedQuery(
        params,
        defaultQuery,
        hasDefaultView ? FEED_QUERY_KEYS : FEED_SIDEBAR_KEYS
      );
    });
  };

  const clearToolbarFilters = () => {
    // Without a default view this clears only sponsor, committee, status and
    // sort; search stays.
    if (hasDefaultView) {
      setSearchQuery(new URLSearchParams(defaultQuery).get("q") ?? "");
    }
    updateParams((params) => {
      applyFeedQuery(
        params,
        defaultQuery,
        hasDefaultView ? FEED_QUERY_KEYS : FEED_TOOLBAR_KEYS
      );
    });
  };

  const handleApplyView = (query: string) => {
    setSearchQuery(new URLSearchParams(query).get("q") ?? "");
    updateParams((params) => {
      applyFeedQuery(params, query);
      params.delete("bill_id");
    });
    setDetailOpen(false);
    setSelectedBillId(null);
  };

  const activeStat: SessionStatKey | null =
    priorityFilter === "high"
      ? "high_priority"
      : positionFilter === "positioned"
        ? "positioned"
        : !debouncedSearch && canonicalFeedQuery(searchParams, FEED_FILTER_KEYS) === ""
          ? "tracked"
          : null;

  const handleStatSelect = (key: SessionStatKey) => {
    updateParams((params) => {
      if (key === "tracked") {
        // Tracked means "everything in the cycle", and activeStat only lights
        // this tile when no filter narrows the feed — so the click has to
        // clear them too or it silently highlights nothing. The search box
        // has its own clear and stays.
        clearFeedFilters(params);
      } else if (key === "positioned") {
        params.set("position", "positioned");
        params.delete("priority");
      } else {
        params.set("priority", "high");
        // High priority implies positioned; clear stance-specific filter.
        params.delete("position");
      }
    });
  };

  const filterSidebarProps = {
    cycle,
    sessionOptions,
    positionFilter,
    priorityFilter,
    departmentFilter,
    expertFilter,
    expertRole,
    experts,
    hasMyExpert: myExpertId !== null,
    // Only once the roster has loaded: a failed read is not "not on the roster".
    notOnRoster: expertsLoaded && myExpertId === null,
    rosterFailed,
    chamberFilter,
    watchFilter,
    skippedCommitteeFilter,
    tagFilter,
    userTags,
    allSessions,
    hasActiveFilters: sidebarHasActiveFilters,
    onCycleChange: handleCycleChange,
    onPositionChange: (value: PositionFilter) => {
      updateParams((params) => setOrDelete(params, "position", value));
    },
    onPriorityChange: (value: BillPriority | "all") => {
      updateParams((params) => setOrDelete(params, "priority", value));
    },
    onDepartmentChange: (value: DepartmentFilter) => {
      updateParams((params) =>
        setOrDelete(params, "department", formatDepartmentParam(value))
      );
    },
    onExpertChange: (value: ExpertFilter) => {
      updateParams((params) => {
        setOrDelete(params, "expert", value);
        // The role only means something with a specific expert chosen.
        if (value === "all") params.delete("expert_role");
      });
    },
    onExpertRoleChange: (value: ExpertFilterRole) => {
      updateParams((params) =>
        setOrDelete(params, "expert_role", value, "assigned")
      );
    },
    onChamberChange: (value: BillChamber | "all") => {
      updateParams((params) => setOrDelete(params, "chamber", value));
    },
    onWatchChange: (value: boolean) => {
      updateParams((params) => {
        if (value) params.set("watch", "1");
        else params.delete("watch");
      });
    },
    onSkippedCommitteeChange: (value: boolean) => {
      updateParams((params) => {
        if (value) params.set("skipped_committee", "1");
        else params.delete("skipped_committee");
      });
    },
    onTagChange: (value: string) => {
      updateParams((params) => setOrDelete(params, "tag", value));
    },
    impactFilter,
    onImpactChange: (value: string) => {
      updateParams((params) => setOrDelete(params, "impact", value));
    },
    onAllSessionsChange: (value: boolean) => {
      updateParams((params) => {
        if (value) {
          params.set("all_sessions", "1");
        } else {
          params.delete("all_sessions");
          // Back to one session: a category, sponsor or committee picked from
          // every session's list may not be in it, so they clear, as on a
          // session change. Turning it on keeps them: every session has them.
          params.delete("impact");
          params.delete("sponsor");
          params.delete("committee");
        }
      });
    },
    onClearAll: clearSidebarFilters,
  };

  return (
    <div className={cn("flex-1 overflow-auto", askJackDocked && "lg:pr-[400px]")}>
      <div className="px-6 pt-6 max-w-7xl mx-auto w-full space-y-4 mb-4">
        <FeedHeader
          cycle={cycle}
          search={
            <BillSearchBar
              id="feed-search"
              value={searchQuery}
              onValueChange={setSearchQuery}
              onSelect={(bill) => handleOpenBill(bill.id)}
              onSubmit={handleSearchSubmit}
              onClear={handleClearSearch}
              cycle={allSessions ? null : cycle}
              placeholder="Search by bill number, title, or sponsor..."
            />
          }
        />
        <SessionStatsStrip
          stats={stats}
          isLoading={statsLoading}
          active={activeStat}
          onSelect={handleStatSelect}
        />
      </div>

      <div className="px-6 pb-6 max-w-7xl mx-auto w-full">
        <div className="flex gap-6 items-start">
          <FeedFilterSidebar
            {...filterSidebarProps}
            // Capped at the screen and scrolled on its own, so the last
            // filters are reachable without reaching the end of the list.
            className="hidden lg:block w-64 shrink-0 sticky top-4 self-start max-h-[calc(100vh-2rem)] overflow-y-auto rounded-lg border bg-card p-4"
          />

          <div className="flex-1 min-w-0 space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="lg:hidden h-8 gap-1.5 text-xs"
                onClick={() => setFiltersOpen(true)}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Filters
                {sidebarHasActiveFilters && (
                  <span className="ml-0.5 rounded-full bg-primary/10 px-1.5 text-[10px] font-medium text-primary">
                    On
                  </span>
                )}
              </Button>

              <span className="text-xs text-muted-foreground flex items-center gap-1">
                {isFetching && !isFetchingNextPage && (
                  <Loader2 className="h-3 w-3 animate-spin" />
                )}
                {loadedCount.toLocaleString()} of {totalCount.toLocaleString()}{" "}
                bills
              </span>

              <div className="flex items-center gap-2 ml-auto flex-wrap">
                <FeedSavedViews
                  currentQuery={currentQuery}
                  views={savedViews}
                  onApply={handleApplyView}
                />

                {/* Next to Saved views, as asked on PIP-1522. */}
                <SponsorFilter
                  cycle={cycle}
                  allSessions={allSessions}
                  value={sponsorFilter}
                  onChange={(value) =>
                    updateParams((params) => setOrDelete(params, "sponsor", value))
                  }
                  className="h-8 w-[180px]"
                />

                {/* Next to Sponsor, as PIP-1535 follows its pattern. */}
                <CommitteeFilter
                  cycle={cycle}
                  allSessions={allSessions}
                  value={committeeFilter}
                  onChange={(value) =>
                    updateParams((params) => setOrDelete(params, "committee", value))
                  }
                  className="h-8 w-[180px]"
                />

                <Select
                  value={statusFilter}
                  onValueChange={(v) =>
                    updateParams((params) =>
                      setOrDelete(params, "status", v)
                    )
                  }
                >
                  <SelectTrigger className="w-[150px] h-8 text-xs">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Statuses</SelectItem>
                    {BILL_STATUS_OPTIONS.map(({ value, label }) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={sort}
                  onValueChange={(v) =>
                    updateParams((params) => {
                      if (v === "newest") params.delete("sort");
                      else params.set("sort", v);
                    })
                  }
                >
                  <SelectTrigger className="w-[150px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="newest">Newest First</SelectItem>
                    <SelectItem value="oldest">Oldest First</SelectItem>
                    <SelectItem value="introduced_date">
                      Introduced date
                    </SelectItem>
                    <SelectItem value="relevance_desc">
                      Most relevant first
                    </SelectItem>
                    <SelectItem value="relevance_asc">
                      Least relevant first
                    </SelectItem>
                    <SelectItem value="sponsor">Sponsor (A–Z)</SelectItem>
                    <SelectItem value="committee">Committee (A–Z)</SelectItem>
                  </SelectContent>
                </Select>

                {toolbarHasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearToolbarFilters}
                    className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                {isBillFeedTimeout(error)
                  ? "This search took too long. Try a bill type (e.g. HB 5875) or turn off Search all sessions."
                  : error.message.includes("personal bill tags") ||
                      error.message === EITHER_TOO_MANY
                    ? error.message
                    : "Failed to load bills. Check your connection and try again."}
              </div>
            )}

            {error ? null : isLoading || !feedReady ? (
              <div className="space-y-3">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-lg" />
                ))}
              </div>
            ) : bills.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
                <FileText className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-base font-medium mb-2">
                  No bills match your current filters
                </h3>
                <p className="text-sm text-muted-foreground text-center max-w-sm">
                  Try adjusting your search or filters.
                </p>
              </div>
            ) : groupedBills ? (
              <div className="space-y-6">
                {groupedBills.groups.map(({ key, heading, roster, bills: groupBills }) => (
                  <div key={key}>
                    <h4 className="text-sm font-semibold text-muted-foreground mb-3 sticky top-0 bg-background py-1 z-10">
                      {groupedBills.by === "sponsor" ? (
                        isLinkableSponsor(heading) ? (
                          <SponsorLink
                            name={heading}
                            onSelect={handleSponsorSelect}
                            roster={roster}
                          />
                        ) : (
                          "No sponsor"
                        )
                      ) : groupedBills.by === "committee" ? (
                        (heading ?? NO_COMMITTEE_LABEL)
                      ) : (
                        heading
                      )}
                    </h4>
                    <div className="space-y-3">
                      {groupBills.map((bill) => (
                        <BillCard
                          key={bill.id}
                          bill={bill}
                          tags={tagsByBill[bill.id]}
                          showSession={allSessions}
                          tieBarPackage={tieBarPackages.packageFor(bill.id)}
                          tieBarPackagesPending={tieBarPackages.pending}
                          onOpen={handleOpenBill}
                          onSponsorSelect={handleSponsorSelect}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {bills.map((bill) => (
                  <BillCard
                    key={bill.id}
                    bill={bill}
                    tags={tagsByBill[bill.id]}
                    showSession={allSessions}
                    tieBarPackage={tieBarPackages.packageFor(bill.id)}
                          tieBarPackagesPending={tieBarPackages.pending}
                    onOpen={handleOpenBill}
                    onSponsorSelect={handleSponsorSelect}
                  />
                ))}
              </div>
            )}

            {!error && hasNextPage && (
              <div className="flex items-center justify-center pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 text-muted-foreground"
                  disabled={isFetchingNextPage}
                  onClick={() => fetchNextPage()}
                >
                  {isFetchingNextPage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Circle className="h-2 w-2 fill-current" />
                  )}
                  {/* The sponsor and committee sorts are by name, not date, so "earlier" does not fit them. */}
                  {sort === "sponsor" || sort === "committee" ? "Load more bills" : "Load earlier bills"}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="left" className="w-[300px] sm:max-w-sm overflow-y-auto">
          <SheetHeader className="mb-4">
            <SheetTitle>Filters</SheetTitle>
          </SheetHeader>
          <FeedFilterSidebar {...filterSidebarProps} hideHeading inSheet />
        </SheetContent>
      </Sheet>

      <BillDetailSheet
        billId={selectedBillId}
        open={detailOpen}
        onOpenChange={handleDetailOpenChange}
        onOpenBill={handleOpenBill}
        onSponsorSelect={handleSponsorSelect}
        expanded={detailExpanded}
        onExpandedChange={handleExpandedChange}
      />

      {askJackDocked && (
        <AskJackPanel className="fixed inset-0 z-50 lg:left-auto lg:z-30 lg:w-[400px] lg:border-l" />
      )}
    </div>
  );
}

/** Shows the redesign (PIP-1561) while the New UI switch is on. */
export default function FeedPage() {
  const { enabled } = useNewUI();
  return enabled ? <NewFeedPage /> : <CurrentFeedPage />;
}

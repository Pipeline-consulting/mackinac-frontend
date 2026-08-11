import { useMemo, useState } from "react";
import { Search, X, FileText, Loader2, Circle } from "lucide-react";

import { BillCard } from "@/components/feed/BillCard";
import { BillDetailSheet } from "@/components/feed/BillDetailSheet";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  BILL_STATUS_OPTIONS,
  CHAMBERS,
  DEFAULT_LEGISLATIVE_CYCLE,
  POSITION_OPTIONS,
  formatCycleLabel,
  groupDateKey,
  type BillChamber,
  type BillSortOption,
  type BillStatusDb,
  type PositionFilter,
} from "@/data/bills";
import {
  useBillFeedStats,
  useBillImpactAreas,
  useBills,
  useLegislativeCycles,
} from "@/hooks/useBills";

export default function FeedPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [chamberFilter, setChamberFilter] = useState<BillChamber | "all">("all");
  const [statusFilter, setStatusFilter] = useState<BillStatusDb | "all">("all");
  const [impactFilter, setImpactFilter] = useState<string>("all");
  const [positionFilter, setPositionFilter] = useState<PositionFilter>("all");
  const [sort, setSort] = useState<BillSortOption>("newest");
  const [selectedBillId, setSelectedBillId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [cycle, setCycle] = useState(DEFAULT_LEGISLATIVE_CYCLE);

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
      search: debouncedSearch,
      sort,
    }),
    [
      cycle,
      chamberFilter,
      statusFilter,
      impactFilter,
      positionFilter,
      debouncedSearch,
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
  } = useBills(filters);
  const { data: stats } = useBillFeedStats(cycle);
  const { data: impactAreas = [] } = useBillImpactAreas(cycle);

  const bills = data?.bills ?? [];
  const totalCount = data?.totalCount ?? 0;
  const loadedCount = data?.loadedCount ?? bills.length;

  const groupedBills = useMemo(() => {
    if (sort !== "newest" && sort !== "oldest") return null;
    const groups: Record<string, typeof bills> = {};
    for (const bill of bills) {
      const key = groupDateKey(bill.lastActionAt);
      if (!groups[key]) groups[key] = [];
      groups[key].push(bill);
    }
    return groups;
  }, [bills, sort]);

  const handleSearchSubmit = () => {
    setDebouncedSearch(searchQuery.trim());
  };

  const handleOpenBill = (billId: string) => {
    setSelectedBillId(billId);
    setDetailOpen(true);
  };

  const handleCycleChange = (nextCycle: string) => {
    setCycle(nextCycle);
    setImpactFilter("all");
    setDetailOpen(false);
    setSelectedBillId(null);
  };

  const activeFilterCount = [
    chamberFilter,
    statusFilter,
    impactFilter,
    positionFilter,
  ].filter((f) => f !== "all").length;

  const clearFilters = () => {
    setChamberFilter("all");
    setStatusFilter("all");
    setImpactFilter("all");
    setPositionFilter("all");
    setSearchQuery("");
    setDebouncedSearch("");
    setSort("newest");
  };

  return (
    <div className="flex-1 overflow-auto">
      <div className="px-6 pt-6 max-w-7xl mx-auto w-full">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h1 className="text-2xl font-bold">Bill Feed</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Michigan Legislature · {formatCycleLabel(cycle)} session
            </p>
          </div>
          <span className="text-xs font-medium px-3 py-1 rounded-full border bg-muted/50">
            {formatCycleLabel(cycle)} SESSION
          </span>
        </div>

        {stats && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
            <StatPill label="Total bills" value={stats.total} />
            <StatPill label="House" value={stats.house} />
            <StatPill label="Senate" value={stats.senate} />
            <StatPill label="In committee" value={stats.inCommittee} />
            <StatPill label="Signed" value={stats.signed} />
          </div>
        )}
      </div>

      <div className="border-b">
        <div className="px-6 max-w-7xl mx-auto">
          <div className="flex gap-6">
            <button className="pb-3 text-sm font-medium border-b-2 border-primary text-foreground transition-colors">
              Bills
            </button>
          </div>
        </div>
      </div>

      <div className="px-6 py-6 max-w-7xl mx-auto w-full space-y-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="relative flex gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
                placeholder="Search bills..."
                className="pl-9 w-64 h-8 text-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setDebouncedSearch("");
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
                </button>
              )}
            </div>
            <Button
              size="sm"
              variant="secondary"
              className="h-8 text-xs"
              onClick={handleSearchSubmit}
            >
              Search
            </Button>
          </div>

          <div className="flex items-center gap-2 ml-auto flex-wrap">
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              {isFetching && !isFetchingNextPage && (
                <Loader2 className="h-3 w-3 animate-spin" />
              )}
              {loadedCount.toLocaleString()} of {totalCount.toLocaleString()}{" "}
              bills
            </span>

            <Select
              value={positionFilter}
              onValueChange={(v) => setPositionFilter(v as PositionFilter)}
            >
              <SelectTrigger className="w-[130px] h-8 text-xs">
                <SelectValue placeholder="All Bills" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Bills</SelectItem>
                {POSITION_OPTIONS.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
                <SelectItem value="unset">Unset</SelectItem>
              </SelectContent>
            </Select>

            <Select value={cycle} onValueChange={handleCycleChange}>
              <SelectTrigger className="w-[180px] h-8 text-xs">
                <SelectValue placeholder="Session" />
              </SelectTrigger>
              <SelectContent>
                {sessionOptions.map(({ cycle: optionCycle, billCount }) => (
                  <SelectItem key={optionCycle} value={optionCycle}>
                    {billCount > 0
                      ? `${formatCycleLabel(optionCycle)} (${billCount.toLocaleString()})`
                      : formatCycleLabel(optionCycle)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={chamberFilter}
              onValueChange={(v) => setChamberFilter(v as BillChamber | "all")}
            >
              <SelectTrigger className="w-[130px] h-8 text-xs">
                <SelectValue placeholder="Chamber" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Chambers</SelectItem>
                {CHAMBERS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as BillStatusDb | "all")}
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

            <Select value={impactFilter} onValueChange={setImpactFilter}>
              <SelectTrigger className="w-[180px] h-8 text-xs">
                <SelectValue placeholder="Impact" />
              </SelectTrigger>
              <SelectContent className="max-h-64">
                <SelectItem value="all">All Impact Areas</SelectItem>
                {impactAreas.map((area) => (
                  <SelectItem key={area} value={area} className="text-xs">
                    {area}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={sort}
              onValueChange={(v) => setSort(v as BillSortOption)}
            >
              <SelectTrigger className="w-[150px] h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="newest">Newest First</SelectItem>
                <SelectItem value="oldest">Oldest First</SelectItem>
                <SelectItem value="introduced_date">Introduced date</SelectItem>
              </SelectContent>
            </Select>

            {(activeFilterCount > 0 ||
              debouncedSearch ||
              sort !== "newest") && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            Failed to load bills. Check your connection and try again.
          </div>
        )}

        {isLoading ? (
          <div className="flex justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : bills.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
            <FileText className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-base font-medium mb-2">No bills found</h3>
            <p className="text-sm text-muted-foreground text-center max-w-sm">
              Try adjusting your search or filters.
            </p>
          </div>
        ) : groupedBills ? (
          <div className="space-y-6">
            {Object.entries(groupedBills).map(([date, dateBills]) => (
              <div key={date}>
                <h4 className="text-sm font-semibold text-muted-foreground mb-3 sticky top-0 bg-background py-1 z-10">
                  {date}
                </h4>
                <div className="space-y-3">
                  {dateBills.map((bill) => (
                    <BillCard
                      key={bill.id}
                      bill={bill}
                      onOpen={handleOpenBill}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {bills.map((bill) => (
              <BillCard key={bill.id} bill={bill} onOpen={handleOpenBill} />
            ))}
          </div>
        )}

        {hasNextPage && (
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
              Load earlier bills
            </Button>
          </div>
        )}
      </div>

      <BillDetailSheet
        billId={selectedBillId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
}

function StatPill({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-lg font-semibold tabular-nums">
        {value.toLocaleString()}
      </p>
    </div>
  );
}

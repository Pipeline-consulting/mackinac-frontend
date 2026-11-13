import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Circle, FolderHeart, Loader2 } from "lucide-react";

import { BillCard } from "@/components/feed/BillCard";
import { DepartmentMultiSelect } from "@/components/feed/DepartmentMultiSelect";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/contexts/AuthContext";
import { DEFAULT_LEGISLATIVE_CYCLE, formatCycleLabel } from "@/data/bills";
import { useBillTagsForBills } from "@/hooks/useBillUserTags";
import { useBills } from "@/hooks/useBills";
import { useDepartmentFollows, useSetDepartmentFollows } from "@/hooks/useDepartmentFollows";
import { useDepartments } from "@/hooks/useDepartments";
import { useTieBarPackages } from "@/hooks/useTieBarPackages";

/**
 * My Bills → My departments (PIP-1525): follow departments, and see this
 * session's bills assigned to any of them. Following is awareness only; it
 * sends no expert request and no email.
 */
export function FollowedDepartmentsTab() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const follows = useDepartmentFollows(user?.id);
  const saveFollows = useSetDepartmentFollows(user?.id);
  const { sort } = useDepartments();
  const followed = useMemo(() => sort(follows.data ?? []), [follows.data, sort]);
  const notReady = follows.isSuccess && follows.data === null;
  // While a save runs, the picker shows what was just chosen, not the old set.
  const pickerValue = saveFollows.isPending ? sort(saveFollows.variables.next) : followed;

  const feed = useBills(
    { cycle: DEFAULT_LEGISLATIVE_CYCLE, department: followed, sort: "newest" },
    { enabled: followed.length > 0 }
  );
  // The feed keeps the previous result on screen while a new filter loads;
  // after the followed set changes those are the old departments' bills.
  const switching = feed.isPlaceholderData;
  const bills = feed.data?.bills ?? [];
  // Every bill here must be in a followed department. One that is not means
  // the department filter was dropped (the feed's fallback when it cannot
  // read positions), which would list every bill: shown as a failure instead.
  const followedSet = useMemo(() => new Set(followed), [followed]);
  // Only once a fetch has settled: a cached list is patched in place when a
  // bill's departments change, so while it refetches it can briefly hold a
  // bill that has just left the followed departments. That is out of date,
  // not a dropped filter.
  const filterDropped =
    !switching &&
    !feed.isFetching &&
    bills.some((bill) => !bill.departments.some((slug) => followedSet.has(slug)));
  const { data: tagsByBill = {} } = useBillTagsForBills(bills.map((bill) => bill.id));
  const tieBarPackages = useTieBarPackages(bills.map((bill) => bill.legislativeCycle));
  const openBill = (billId: string) => navigate(`/feed?bill_id=${billId}`);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5 rounded-lg border bg-card p-4">
        <p className="text-xs font-medium text-muted-foreground">Departments you follow</p>
        <div className="max-w-sm">
          <DepartmentMultiSelect
            value={pickerValue}
            onChange={(next) =>
              saveFollows.mutate({ current: follows.data ?? [], next })
            }
            placeholder="Choose departments to follow"
            disabled={!follows.isSuccess || notReady || saveFollows.isPending}
            className="text-xs"
          />
        </div>
        <p className="text-[11px] text-muted-foreground">
          {notReady
            ? "Following departments will work once the latest database update is applied."
            : "Bills assigned to these departments show below. Following only shows them to you; it does not assign the bill or email anyone."}
        </p>
        {follows.error && (
          <p role="alert" className="text-[11px] text-destructive">
            Could not load the departments you follow. Refresh to try again.
          </p>
        )}
      </div>

      {follows.error || notReady ? null : follows.isLoading ||
        (followed.length > 0 && (feed.isLoading || switching)) ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-lg" />
          ))}
        </div>
      ) : followed.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
          <FolderHeart className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-base font-medium mb-2">You do not follow any departments</h3>
          <p className="text-sm text-muted-foreground text-center max-w-sm">
            Choose departments above and the bills assigned to them will show up here.
          </p>
        </div>
      ) : feed.error || filterDropped ? (
        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          Failed to load the bills in your departments. Check your connection and try again.
        </div>
      ) : bills.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 border-2 border-dashed border-border rounded-lg">
          <FolderHeart className="h-12 w-12 text-muted-foreground mb-4" />
          <h3 className="text-base font-medium mb-2">No bills in your departments yet</h3>
          <p className="text-sm text-muted-foreground text-center max-w-sm">
            When a bill in {formatCycleLabel(DEFAULT_LEGISLATIVE_CYCLE)} is assigned to one of
            them, it will show up here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {feed.data?.totalCount.toLocaleString()}{" "}
            {feed.data?.totalCount === 1 ? "bill" : "bills"} in your departments this session,
            newest first
          </p>
          {bills.map((bill) => (
            <BillCard
              key={bill.id}
              bill={bill}
              tags={tagsByBill[bill.id]}
              tieBarPackage={tieBarPackages.packageFor(bill.id)}
              tieBarPackagesPending={tieBarPackages.pending}
              onOpen={openBill}
            />
          ))}
          {feed.hasNextPage && (
            <div className="flex items-center justify-center pt-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-2 text-muted-foreground"
                disabled={feed.isFetchingNextPage}
                onClick={() => feed.fetchNextPage()}
              >
                {feed.isFetchingNextPage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Circle className="h-2 w-2 fill-current" />
                )}
                Load earlier bills
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

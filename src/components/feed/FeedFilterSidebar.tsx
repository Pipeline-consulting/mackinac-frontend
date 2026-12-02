import type { ReactNode } from "react";
import { useId } from "react";
import { Eye } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CHAMBERS,
  BILL_STATUS_OPTIONS,
  EXPERT_FILTER_ME,
  EXPERT_FILTER_ROLES,
  POSITION_OPTIONS,
  PRIORITY_OPTIONS,
  expertDisplayName,
  formatCycleLabel,
  type BillChamber,
  type BillPriority,
  type BillSortOption,
  type DbBillExpert,
  type DepartmentFilter,
  type ExpertFilter,
  type ExpertFilterRole,
  type PositionFilter,
} from "@/data/bills";
import { DepartmentMultiSelect } from "@/components/feed/DepartmentMultiSelect";
import { OfficialCategoryFilter } from "@/components/feed/OfficialCategoryFilter";
import {
  PositionDefinitionsHelp,
  PriorityDefinitionsHelp,
  WatchingDefinitionHelp,
} from "@/components/feed/DefinitionsHelp";
import type { LegislativeCycleOption } from "@/hooks/useBills";
import type { BillUserTag } from "@/hooks/useBillUserTags";
import { OFFICIAL_CATEGORY_LABEL } from "@/lib/officialCategories";
import { SponsorFilter } from "@/components/feed/SponsorFilter";
import { CommitteeFilter } from "@/components/feed/CommitteeFilter";
import { FeedSavedViews } from "@/components/feed/FeedSavedViews";
import type { BillFeedView } from "@/hooks/useBillFeedViews";

export interface FeedFilterSidebarProps {
  cycle: string;
  sessionOptions: LegislativeCycleOption[];
  positionFilter: PositionFilter;
  priorityFilter: BillPriority | "all";
  departmentFilter: DepartmentFilter;
  expertFilter: ExpertFilter;
  expertRole: ExpertFilterRole;
  experts: DbBillExpert[];
  /** The roster expert behind the login, if any; adds a "Me" option. */
  hasMyExpert: boolean;
  /** The roster has loaded and this login is not on it, so "Me" matches nothing. */
  notOnRoster: boolean;
  /** The roster could not be read, so "Me" cannot be matched to anyone. */
  rosterFailed: boolean;
  chamberFilter: BillChamber | "all";
  watchFilter: boolean;
  skippedCommitteeFilter: boolean;
  tagFilter: string;
  userTags: BillUserTag[];
  /** Official Category (`impact`): a category, or "all". */
  impactFilter: string;
  sponsorFilter: string;
  committeeFilter: string;
  statusFilter: string;
  sort: BillSortOption;
  currentQuery: string;
  savedViews: BillFeedView[];
  allSessions: boolean;
  hasActiveFilters: boolean;
  onCycleChange: (cycle: string) => void;
  onPositionChange: (value: PositionFilter) => void;
  onPriorityChange: (value: BillPriority | "all") => void;
  onDepartmentChange: (value: DepartmentFilter) => void;
  onExpertChange: (value: ExpertFilter) => void;
  onExpertRoleChange: (value: ExpertFilterRole) => void;
  onChamberChange: (value: BillChamber | "all") => void;
  onWatchChange: (value: boolean) => void;
  onSkippedCommitteeChange: (value: boolean) => void;
  onTagChange: (value: string) => void;
  onImpactChange: (value: string) => void;
  onSponsorChange: (value: string) => void;
  onCommitteeChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onSortChange: (value: BillSortOption) => void;
  onApplyView: (query: string) => void;
  onAllSessionsChange: (value: boolean) => void;
  onClearAll: () => void;
  className?: string;
  search?: ReactNode;
  /** Hide the "Filters" heading (e.g. when a Sheet already provides a title). */
  hideHeading?: boolean;
  /**
   * Rendered in the narrow-screen Filters sheet. Its pick lists are modal
   * there, or the sheet's scroll lock stops a long list scrolling.
   */
  inSheet?: boolean;
}

export function FeedFilterSidebar({
  cycle,
  sessionOptions,
  positionFilter,
  priorityFilter,
  departmentFilter,
  expertFilter,
  expertRole,
  experts,
  hasMyExpert,
  notOnRoster,
  rosterFailed,
  chamberFilter,
  watchFilter,
  skippedCommitteeFilter,
  tagFilter,
  userTags,
  impactFilter,
  sponsorFilter,
  committeeFilter,
  statusFilter,
  sort,
  currentQuery,
  savedViews,
  allSessions,
  hasActiveFilters,
  onCycleChange,
  onPositionChange,
  onPriorityChange,
  onDepartmentChange,
  onExpertChange,
  onExpertRoleChange,
  onChamberChange,
  onWatchChange,
  onSkippedCommitteeChange,
  onTagChange,
  onImpactChange,
  onSponsorChange,
  onCommitteeChange,
  onStatusChange,
  onSortChange,
  onApplyView,
  onAllSessionsChange,
  onClearAll,
  className,
  search,
  hideHeading = false,
  inSheet = false,
}: FeedFilterSidebarProps) {
  // The pane renders twice (desktop, and the narrow-screen sheet), so ids differ.
  const categoryId = useId();
  return (
    <aside className={`flex min-h-0 flex-col ${className ?? ""}`}>
      {(!hideHeading || search || hasActiveFilters) && (
        <div className="shrink-0 border-b bg-background px-4 pb-4 pt-6">
          <div className="flex items-center justify-between gap-2">
            {!hideHeading && <h2 className="text-sm font-semibold">Filters</h2>}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onClearAll}
                className="ml-auto text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                Clear All Filters
              </button>
            )}
          </div>
          {search ? <div className="pt-4">{search}</div> : null}
        </div>
      )}

      <div className={inSheet ? "p-4" : "min-h-0 flex-1 overflow-y-auto p-4"}>
        <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Label className="text-xs text-muted-foreground">Saved views</Label>
          <FeedSavedViews
            currentQuery={currentQuery}
            views={savedViews}
            onApply={onApplyView}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Sponsor</Label>
          <SponsorFilter
            cycle={cycle}
            allSessions={allSessions}
            value={sponsorFilter}
            onChange={onSponsorChange}
            className="h-9 w-full text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Committee</Label>
          <CommitteeFilter
            cycle={cycle}
            allSessions={allSessions}
            value={committeeFilter}
            onChange={onCommitteeChange}
            className="h-9 w-full text-xs"
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select value={statusFilter} onValueChange={onStatusChange}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All statuses" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {BILL_STATUS_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Sort by</Label>
          <Select value={sort} onValueChange={(value) => onSortChange(value as BillSortOption)}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">Newest first</SelectItem>
              <SelectItem value="oldest">Oldest first</SelectItem>
              <SelectItem value="introduced_date">Introduced date</SelectItem>
              <SelectItem value="relevance_desc">Most relevant first</SelectItem>
              <SelectItem value="relevance_asc">Least relevant first</SelectItem>
              <SelectItem value="sponsor">Sponsor (A–Z)</SelectItem>
              <SelectItem value="committee">Committee (A–Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Your tags</Label>
          <Select value={tagFilter} onValueChange={onTagChange}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All tags" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tags</SelectItem>
              {userTags.map((tag) => (
                <SelectItem key={tag.id} value={tag.id}>
                  {tag.name}
                </SelectItem>
              ))}
              {tagFilter !== "all" &&
                !userTags.some((tag) => tag.id === tagFilter) && (
                  <SelectItem value={tagFilter}>Selected tag</SelectItem>
                )}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <Label className="text-xs text-muted-foreground">Priority</Label>
            <PriorityDefinitionsHelp />
          </div>
          <Select
            value={priorityFilter}
            onValueChange={(v) => onPriorityChange(v as BillPriority | "all")}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Priorities" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Priorities</SelectItem>
              {PRIORITY_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3 rounded-md border px-3 py-2">
            <Label
              htmlFor="feed-all-sessions"
              className="text-xs font-medium cursor-pointer"
            >
              Search all sessions
            </Label>
            <Switch
              id="feed-all-sessions"
              checked={allSessions}
              onCheckedChange={onAllSessionsChange}
              aria-describedby="feed-all-sessions-hint"
            />
          </div>
          {allSessions && (
            <p id="feed-all-sessions-hint" className="text-[11px] text-muted-foreground">
              Results include every session.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Cycle</Label>
          <Select
            value={cycle}
            onValueChange={onCycleChange}
            disabled={allSessions}
          >
            <SelectTrigger className="h-9 text-xs">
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
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Department</Label>
          <DepartmentMultiSelect
            value={departmentFilter}
            onChange={onDepartmentChange}
            placeholder="All Departments"
            className="text-xs"
            modal={inSheet}
          />
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Expert</Label>
          <Select
            value={expertFilter}
            onValueChange={(v) => onExpertChange(v as ExpertFilter)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Experts" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Experts</SelectItem>
              {/* Kept for a shared or restored "expert=me" link, so the select
                  never shows blank. */}
              {(hasMyExpert || expertFilter === EXPERT_FILTER_ME) && (
                <SelectItem value={EXPERT_FILTER_ME}>Me</SelectItem>
              )}
              {experts
                .filter(
                  (expert) =>
                    expert.is_active || expert.id === expertFilter
                )
                .map((expert) => (
                  <SelectItem key={expert.id} value={expert.id}>
                    {expertDisplayName(expert.first_name, expert.last_name)}
                    {!expert.is_active ? " (inactive)" : ""}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
          {expertFilter === EXPERT_FILTER_ME && rosterFailed && (
            <p role="alert" className="text-[11px] leading-snug text-destructive">
              Could not load the expert roster, so Me cannot be matched. Refresh to try again.
            </p>
          )}
          {expertFilter === EXPERT_FILTER_ME && notOnRoster && (
            <p className="text-[11px] leading-snug text-muted-foreground">
              You are not on the expert roster, so no bills match Me.
            </p>
          )}
          {expertFilter !== "all" && (
            <ToggleGroup
              type="single"
              variant="outline"
              size="sm"
              value={expertRole}
              onValueChange={(value) => {
                // Clicking the selected item reports "", which would clear the choice.
                if (value) onExpertRoleChange(value as ExpertFilterRole);
              }}
              aria-label="Match bills this expert is"
              className="w-full"
            >
              {EXPERT_FILTER_ROLES.map(({ value, label }) => (
                <ToggleGroupItem
                  key={value}
                  value={value}
                  className="h-8 flex-1 px-2 text-xs"
                >
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <Label className="text-xs text-muted-foreground">Position</Label>
            <PositionDefinitionsHelp />
          </div>
          <Select
            value={positionFilter}
            onValueChange={(v) => onPositionChange(v as PositionFilter)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Bills" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Bills</SelectItem>
              {positionFilter === "positioned" && (
                <SelectItem value="positioned">Positioned</SelectItem>
              )}
              {POSITION_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
              <SelectItem value="unset">Not set</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* The helper sits outside the label so clicking it does not toggle the filter. */}
        <div className="flex items-center rounded-md border hover:bg-muted/40">
          <label className="flex flex-1 items-center gap-2 px-3 py-2 cursor-pointer">
            <Checkbox
              checked={watchFilter}
              onCheckedChange={(checked) => onWatchChange(checked === true)}
            />
            <Eye className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-xs font-medium">Watch</span>
          </label>
          <WatchingDefinitionHelp className="mr-3" />
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer hover:bg-muted/40">
            <Checkbox
              checked={skippedCommitteeFilter}
              onCheckedChange={(checked) =>
                onSkippedCommitteeChange(checked === true)
              }
            />
            <span className="text-xs font-medium">Skipped committee</span>
          </label>
          <p className="text-[11px] text-muted-foreground">
            Reached the floor without a standing-committee report.
          </p>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">Chamber</Label>
          <Select
            value={chamberFilter}
            onValueChange={(v) => onChamberChange(v as BillChamber | "all")}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Chamber" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Both</SelectItem>
              {CHAMBERS.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={categoryId} className="text-xs text-muted-foreground">
            {OFFICIAL_CATEGORY_LABEL}
          </Label>
          <OfficialCategoryFilter
            id={categoryId}
            modal={inSheet}
            cycle={cycle}
            allSessions={allSessions}
            value={impactFilter}
            onChange={onImpactChange}
          />
        </div>
        </div>
      </div>
    </aside>
  );
}

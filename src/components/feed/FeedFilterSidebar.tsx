import { Eye, Search, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
  DEPARTMENT_OPTIONS,
  EXPERT_FILTER_ME,
  EXPERT_FILTER_ROLES,
  POSITION_OPTIONS,
  PRIORITY_OPTIONS,
  expertDisplayName,
  formatCycleLabel,
  type BillChamber,
  type BillPriority,
  type DbBillExpert,
  type DepartmentFilter,
  type ExpertFilter,
  type ExpertFilterRole,
  type PositionFilter,
} from "@/data/bills";
import {
  PositionDefinitionsHelp,
  PriorityDefinitionsHelp,
  WatchingDefinitionHelp,
} from "@/components/feed/DefinitionsHelp";
import type { LegislativeCycleOption } from "@/hooks/useBills";
import type { BillUserTag } from "@/hooks/useBillUserTags";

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
  searchQuery: string;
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
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onClearSearch: () => void;
  onAllSessionsChange: (value: boolean) => void;
  onClearAll: () => void;
  className?: string;
  /** Hide the "Filters" heading (e.g. when a Sheet already provides a title). */
  hideHeading?: boolean;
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
  searchQuery,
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
  onSearchChange,
  onSearchSubmit,
  onClearSearch,
  onAllSessionsChange,
  onClearAll,
  className,
  hideHeading = false,
}: FeedFilterSidebarProps) {
  return (
    <aside className={className}>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-2">
          {!hideHeading && (
            <h2 className="text-sm font-semibold">Filters</h2>
          )}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className={
                hideHeading
                  ? "text-xs text-muted-foreground hover:text-foreground transition-colors"
                  : "ml-auto text-xs text-muted-foreground hover:text-foreground transition-colors"
              }
            >
              Clear All Filters
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="feed-search" className="text-xs text-muted-foreground">
            Search
          </Label>
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              id="feed-search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearchSubmit()}
              placeholder="Bill number, title, or sponsor..."
              className="pl-9 h-9 text-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={onClearSearch}
                className="absolute right-2 top-1/2 -translate-y-1/2"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="w-full h-8 text-xs"
            onClick={onSearchSubmit}
          >
            Search
          </Button>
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
          <Select
            value={departmentFilter}
            onValueChange={(v) => onDepartmentChange(v as DepartmentFilter)}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Departments</SelectItem>
              {DEPARTMENT_OPTIONS.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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
      </div>
    </aside>
  );
}

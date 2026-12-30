import { Eye, Flag, RefreshCw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RelevanceBadge } from "@/components/feed/RelevanceBadge";
import { NonCurrentBadge } from "@/components/NonCurrentMarker";
import { nonCurrentBill } from "@/utils/nonCurrent";
import { PositionSelect } from "@/components/feed/PositionSelect";
import { PrioritySelect } from "@/components/feed/PrioritySelect";
import { TieBarApplyDialog, type TieBarChange } from "@/components/feed/TieBarApplyDialog";
import { TieBarBadge } from "@/components/feed/TieBarBadge";
import { useTieBarApply } from "@/hooks/useTieBarApply";
import { useUpsertMcppPosition } from "@/hooks/useMcppPosition";
import type { TieBarPackage } from "@/lib/tieBars";
import { WATCHING_TOOLTIP } from "@/data/billDefinitions";
import {
  FEED_CARD_DEPARTMENT_LIMIT,
  type FeedBill,
  isDummyReintroduction,
  sameFieldValue,
  STATUS_BADGE_COLORS,
  formatCycleLabel,
  trimFeedCardTitle,
} from "@/data/bills";
import { labelBadgeClass, labelBorderClass } from "@/data/labelColors";
import { useDepartments } from "@/hooks/useDepartments";
import { OFFICIAL_CATEGORY_LABEL } from "@/lib/officialCategories";
import { SponsorLink } from "@/components/feed/SponsorLink";

interface BillCardProps {
  bill: FeedBill;
  tags?: { id: string; name: string }[];
  /** Show the bill's legislative session. Used when the feed spans every cycle. */
  showSession?: boolean;
  /** The bill's tie-barred package, when it has one (PIP-1316). */
  tieBarPackage?: TieBarPackage;
  /** Packages are still loading, so a missing one may only be "not yet". */
  tieBarPackagesPending?: boolean;
  onOpen: (billId: string) => void;
  /** The sponsor's name shows that lawmaker's bills, in this bill's session (PIP-1522). */
  onSponsorSelect?: (name: string, cycle: string) => void;
}

export function BillCard({
  bill,
  tags = [],
  showSession = false,
  tieBarPackage,
  tieBarPackagesPending = false,
  onOpen,
  onSponsorSelect,
}: BillCardProps) {
  const upsertPosition = useUpsertMcppPosition();
  const { labelFor, sort, isRemoved } = useDepartments();
  const departments = sort(bill.departments);
  const departmentName = (slug: string) =>
    isRemoved(slug) ? `${labelFor(slug)} (removed)` : labelFor(slug);
  const tieBar = useTieBarApply({
    billId: bill.id,
    title: bill.title,
    pkg: tieBarPackage,
    packagesPending: tieBarPackagesPending,
  });
  // Position and priority share the apply-to-package choice, as on bill
  // detail. Re-picking the current value still offers the package, to copy it
  // to the other bills, but does not resave this bill on its own.
  const changeOrOfferPackage = (change: TieBarChange) => {
    tieBar.request(change, () => {
      if (sameFieldValue(change.value, bill[change.field])) return;
      upsertPosition.mutate({ billId: bill.id, [change.field]: change.value });
    });
  };
  const primaryImpact = bill.impactAreas[0];
  const borderColor = primaryImpact
    ? labelBorderClass(primaryImpact)
    : "border-l-slate-300";
  // A bill from a session that has ended is marked wherever it is listed (PIP-1641).
  const pastSession = nonCurrentBill(bill.legislativeCycle);
  // TODO: replace with real cross_cycle_links when available
  const showReintroduction = isDummyReintroduction(bill.id);

  return (
    // Not a button itself: the title is the bill's open control, so the
    // card's own controls (position, priority, sponsor, tie-bar) are not
    // nested inside another button. A click anywhere else on the card still
    // opens the bill, as a convenience for the mouse.
    <Card
      onClick={(e) => {
        // Portaled popups (menus, dialogs) bubble through React but are not
        // inside the card in the DOM; only clicks on the card itself open it.
        if (!e.currentTarget.contains(e.target as Node)) return;
        // A control inside the card that handled the click (the definitions
        // helper, a sponsor link) marks it so; anything else opens the bill.
        if (!e.defaultPrevented) onOpen(bill.id);
      }}
      className={cn(
        "@container border-l-4 p-4 transition-colors hover:bg-muted/40 cursor-pointer",
        borderColor
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2 flex-wrap mb-1.5">
            <span className="text-sm font-semibold text-shakespeare-600 shrink-0">
              {bill.billNumber}
            </span>
            {pastSession ? (
              <NonCurrentBadge marker={pastSession} />
            ) : (
              showSession && (
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 shrink-0"
                >
                  {formatCycleLabel(bill.legislativeCycle)}
                </Badge>
              )
            )}
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 shrink-0">
              {bill.chamber}
            </Badge>
            {tieBarPackage && (
              <TieBarBadge billId={bill.id} pkg={tieBarPackage} onOpenBill={onOpen} />
            )}
            {bill.isWatched && (
              <span
                className="inline-flex items-center gap-0.5 rounded-full border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700"
                title={WATCHING_TOOLTIP}
              >
                <Eye className="h-2.5 w-2.5" />
                Watch
              </span>
            )}
            {tags.map((tag) => (
              <span
                key={tag.id}
                className="inline-flex max-w-[140px] items-center rounded-none border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[10px] font-medium text-violet-800"
                title={tag.name}
              >
                <span className="truncate">{tag.name}</span>
              </span>
            ))}
            <h3 className="text-sm font-semibold leading-snug" title={bill.title}>
              {/* Opens the bill: Enter or Space click it, and the click
                  reaches the card's handler above. */}
              <button
                type="button"
                className="rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {trimFeedCardTitle(bill.title)}
              </button>
            </h3>
          </div>

          <p className="text-[11px] text-muted-foreground mb-2">
            <SponsorLink
              name={bill.sponsorName ?? bill.sponsor}
              onSelect={onSponsorSelect && ((name) => onSponsorSelect(name, bill.legislativeCycle))}
              roster={bill}
            />
            {bill.committee && bill.committee !== "—" && (
              <>
                <span className="mx-1.5">&middot;</span>
                <span>{bill.committee}</span>
              </>
            )}
          </p>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Ownership labels, so they lead the row. Neutral scheme on purpose
                — they must not compete with the semantic status colors. Past the
                limit the rest fold into one "+n" chip that names them on hover. */}
            {departments.slice(0, FEED_CARD_DEPARTMENT_LIMIT).map((department) => (
              <span
                key={department}
                className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-muted text-muted-foreground max-w-[200px] truncate"
                title={`Department: ${departmentName(department)}`}
              >
                {labelFor(department)}
              </span>
            ))}
            {departments.length > FEED_CARD_DEPARTMENT_LIMIT && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-muted text-muted-foreground"
                title={`Departments: ${departments.map(departmentName).join(", ")}`}
              >
                +{departments.length - FEED_CARD_DEPARTMENT_LIMIT}
              </span>
            )}
            {(bill.expertName || bill.expertId) && (
              <span
                className="text-[10px] px-2 py-0.5 rounded-full border font-medium bg-slate-900 text-white max-w-[200px] truncate"
                title={
                  bill.expertRequestStatus === "responded"
                    ? `Expert answered: ${bill.expertName ?? "assigned"}`
                    : bill.expertRequestStatus === "pending"
                      ? `Awaiting reply from ${bill.expertName ?? "expert"}`
                      : `Assigned: ${bill.expertName ?? "expert"}`
                }
              >
                {bill.expertName ?? "Expert"}
                {bill.expertRequestStatus === "responded" ? " · answered" : ""}
                {bill.expertRequestStatus === "pending" ? " · awaiting" : ""}
              </span>
            )}
            {bill.flaggedExperts.length > 0 && (
              /* Awareness only, so it reads apart from the dark "assigned" chip. */
              <span
                className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border font-medium bg-amber-50 text-amber-800 border-amber-200 max-w-[200px]"
                title={`Flagged for awareness: ${bill.flaggedExperts
                  .map((expert) => expert.name)
                  .join(", ")}`}
              >
                <Flag className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">
                  {bill.flaggedExperts.length === 1
                    ? `Flagged: ${bill.flaggedExperts[0].name}`
                    : `Flagged: ${bill.flaggedExperts.length} experts`}
                </span>
              </span>
            )}
            <span
              className={cn(
                "text-[10px] px-2 py-0.5 rounded-full border font-medium",
                STATUS_BADGE_COLORS[bill.statusLabel] ||
                  "bg-slate-100 text-slate-600"
              )}
            >
              {bill.statusLabel}
            </span>
            {bill.impactAreas.slice(0, 2).map((area) => (
              <span
                key={area}
                className={cn(
                  "text-[10px] px-2 py-0.5 rounded-full border font-medium max-w-[200px] truncate",
                  labelBadgeClass(area)
                )}
                title={`${OFFICIAL_CATEGORY_LABEL}: ${area}`}
              >
                {area}
              </span>
            ))}
            {bill.impactAreas.length > 2 && (
              <span
                className="text-[10px] text-muted-foreground"
                title={`${OFFICIAL_CATEGORY_LABEL}: ${bill.impactAreas.join(", ")}`}
              >
                +{bill.impactAreas.length - 2} more
              </span>
            )}
          </div>

          {showReintroduction && (
            <span className="inline-flex items-center gap-1 rounded-full border bg-muted/60 px-2 py-0.5 text-[10px] italic text-muted-foreground mt-2">
              <RefreshCw className="h-2.5 w-2.5" />
              Reintroduction
            </span>
          )}
        </div>

        <div className="flex flex-col items-end gap-3 shrink-0">
          <RelevanceBadge
            billId={bill.id}
            score={bill.relevanceScore}
            dataCompleteness={bill.relevanceDataCompleteness}
            isExcluded={bill.relevanceExcluded}
            exclusionTopics={bill.relevanceExclusionTopics}
            algoVersion={bill.relevanceAlgoVersion}
          />
          {/* Side by side on a wide card, stacked on a narrow one so the title
              keeps its room. One fixed width for both: a new value never
              resizes the column, so the title does not rewrap (PIP-1317, PIP-956). */}
          <div className="flex flex-col items-end gap-2 @3xl:flex-row">
            <PositionSelect
              billId={bill.id}
              value={bill.position}
              disabled={upsertPosition.isPending}
              className="w-[8.5rem]"
              onPick={(position) => changeOrOfferPackage({ field: "position", value: position })}
            />
            <PrioritySelect
              value={bill.priority}
              disabled={upsertPosition.isPending}
              className="w-[8.5rem]"
              onPick={(priority) => changeOrOfferPackage({ field: "priority", value: priority })}
            />
          </div>
          {(tieBar.offersPackage || tieBar.dialog.open) && (
            <TieBarApplyDialog billId={bill.id} billNumber={bill.billNumber} {...tieBar.dialog} />
          )}
        </div>
      </div>
    </Card>
  );
}

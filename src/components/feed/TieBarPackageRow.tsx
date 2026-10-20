import { ChevronLeft, ChevronRight, Link2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { OPTION_ICON_BG, POSITION_STYLES } from "@/components/feed/PositionSelect";
import { STATUS_BADGE_COLORS } from "@/data/bills";
import { useTieBarMemberStates } from "@/hooks/useTieBarPackages";
import type { TieBarPackage } from "@/lib/tieBars";

/**
 * Lists with more than four other bills collapse behind "Show all n bills"
 * (HB 5016 has 15), so a long package does not push the rest of the bill
 * down. Smaller ones, the common case, stay open.
 */
const COLLAPSE_OVER = 5;

interface TieBarPackageRowProps {
  billId: string;
  pkg: TieBarPackage;
  /** Opens another bill in the same sheet. Without it the list is read-only. */
  onOpenBill?: (billId: string) => void;
}

/**
 * The tie-barred package on bill detail (PIP-1316): every bill with its
 * status and position, and previous/next through the package in bill order.
 */
export function TieBarPackageRow({ billId, pkg, onOpenBill }: TieBarPackageRowProps) {
  const tracked = pkg.members.filter((member) => member.id);
  const states = useTieBarMemberStates(tracked.map((member) => member.id!));
  const index = tracked.findIndex((member) => member.id === billId);
  const prev = index > 0 ? tracked[index - 1] : null;
  const next = index >= 0 && index < tracked.length - 1 ? tracked[index + 1] : null;

  const list = (
    <ul className="max-h-56 divide-y divide-indigo-100 overflow-y-auto rounded-md border border-indigo-100 bg-background">
      {pkg.members.map((member) => {
        const state = member.id ? states.data?.get(member.id) : undefined;
        const isCurrent = member.id === billId;
        const position = state?.position ? POSITION_STYLES[state.position] : null;
        return (
          <li
            key={member.key}
            className={cn("flex items-center gap-2 px-2.5 py-1.5 text-xs", isCurrent && "bg-indigo-50")}
          >
            {member.id && onOpenBill && !isCurrent ? (
              <button
                type="button"
                onClick={() => onOpenBill(member.id!)}
                className="shrink-0 font-semibold text-shakespeare-600 hover:underline"
              >
                {member.key}
              </button>
            ) : (
              <span className={cn("shrink-0 font-semibold", !member.id && "text-muted-foreground")}>
                {member.key}
              </span>
            )}
            {isCurrent && <span className="shrink-0 text-[10px] text-indigo-700">This bill</span>}
            <span className="min-w-0 flex-1 truncate text-muted-foreground" title={state?.shortTitle}>
              {member.id ? state?.shortTitle ?? "" : "Not in the tracker"}
            </span>
            {state && (
              <span
                className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  STATUS_BADGE_COLORS[state.statusLabel] || "bg-slate-100 text-slate-600"
                )}
              >
                {state.statusLabel}
              </span>
            )}
            {state && (
              <span
                className={cn(
                  "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium",
                  position && state.position
                    ? cn("text-white", OPTION_ICON_BG[state.position])
                    : "border text-muted-foreground"
                )}
              >
                {position?.label ?? "No position set"}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <section aria-label="Tie-barred package" className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5 text-indigo-700" />
          <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-800">
            Package
          </span>
          <span className="text-xs text-muted-foreground">
            {pkg.members.length} tie-barred bills · they only take effect together
            {index >= 0 && ` · ${index + 1} of ${tracked.length}`}
          </span>
        </div>
        {onOpenBill && (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              disabled={!prev}
              onClick={() => prev?.id && onOpenBill(prev.id)}
              aria-label={prev ? `Previous bill in package: ${prev.key}` : "No previous bill in package"}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              {prev?.key ?? "Previous"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-xs"
              disabled={!next}
              onClick={() => next?.id && onOpenBill(next.id)}
              aria-label={next ? `Next bill in package: ${next.key}` : "No next bill in package"}
            >
              {next?.key ?? "Next"}
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        )}
      </div>

      {pkg.members.length > COLLAPSE_OVER ? (
        // Same open/close pattern as "Show full official title" in the header.
        <details className="group">
          <summary className="cursor-pointer select-none text-xs text-muted-foreground hover:text-foreground">
            <span className="group-open:hidden">Show all {pkg.members.length} bills</span>
            <span className="hidden group-open:inline">Hide all {pkg.members.length} bills</span>
          </summary>
          <div className="mt-2">{list}</div>
        </details>
      ) : (
        list
      )}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  POSITION_OPTIONS,
  isUnsetFieldValue,
  priorityLabel,
  sameFieldValue,
  type BillDepartment,
  type BillFieldValue,
  type BillPriority,
  type McppPositionValue,
} from "@/data/bills";
import { useDepartments } from "@/hooks/useDepartments";
import { useUpsertMcppPackage } from "@/hooks/useMcppPosition";
import { useTieBarMemberStates } from "@/hooks/useTieBarPackages";
import type { TieBarPackage } from "@/lib/tieBars";

export type TieBarChange =
  | { field: "position"; value: McppPositionValue | null }
  | { field: "priority"; value: BillPriority | null }
  | { field: "departments"; value: BillDepartment[] };

function valueLabel(
  field: TieBarChange["field"],
  value: BillFieldValue,
  departmentLabel: (slug: string) => string
): string {
  if (isUnsetFieldValue(value)) return field === "departments" ? "Unassigned" : "Not set";
  if (typeof value !== "string") {
    return value.map(departmentLabel).join(", ");
  }
  if (field === "position") {
    return POSITION_OPTIONS.find((option) => option.value === value)?.label ?? value;
  }
  return priorityLabel(value);
}

interface TieBarApplyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billId: string;
  billNumber: string;
  /** Undefined while the session's packages are still loading. */
  pkg: TieBarPackage | undefined;
  packageLoading: boolean;
  change: TieBarChange | null;
}

/**
 * Save a position, priority or departments on a tie-barred bill, and offer the
 * rest of its package (PIP-1316). Bills already set to a different value are
 * listed with that value and are not overwritten unless the user ticks them.
 *
 * Only values fetched after the dialog opened count: a cached "Not set" may
 * already be a conflict, so Save waits for the fresh read.
 */
export function TieBarApplyDialog({
  open,
  onOpenChange,
  billId,
  billNumber,
  pkg,
  packageLoading,
  change,
}: TieBarApplyDialogProps) {
  const { labelFor, isRemoved } = useDepartments();
  const others = useMemo(
    () => (pkg?.members ?? []).filter((member) => member.id !== billId),
    [pkg, billId]
  );
  // The same bills, in the same query, as the Package row on bill detail.
  const trackedIds = useMemo(
    () => (pkg?.members ?? []).flatMap((member) => (member.id ? [member.id] : [])),
    [pkg]
  );
  const states = useTieBarMemberStates(trackedIds, open && Boolean(pkg));
  const save = useUpsertMcppPackage();
  const [applyToPackage, setApplyToPackage] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // "ready" only once a read started by this opening has finished.
  const [read, setRead] = useState<"loading" | "ready" | "error">("loading");
  const initializedRef = useRef(false);
  const refetchRef = useRef(states.refetch);
  refetchRef.current = states.refetch;
  const hasPackage = Boolean(pkg);

  const field = change?.field ?? "position";
  const value: BillFieldValue = change?.value ?? null;
  // A department an admin has since removed can stay on a bill that already
  // has it but cannot be newly added to one (PIP-1523), so each bill in the
  // package keeps only the removed ones it already has.
  const removedHere =
    change?.field === "departments" ? change.value.filter((slug) => isRemoved(slug)) : [];
  const valueFor = (current: BillFieldValue): BillFieldValue => {
    if (removedHere.length === 0 || !Array.isArray(value)) return value;
    const had = Array.isArray(current) ? current : [];
    return value.filter((slug) => !removedHere.includes(slug) || had.includes(slug));
  };

  // Each opening (and the package arriving, if it was still loading) reads
  // the bills fresh and resets the defaults.
  useEffect(() => {
    if (!open) return;
    setApplyToPackage(true);
    setSelected(new Set());
    setRead("loading");
    initializedRef.current = false;
    if (!hasPackage) return;
    let cancelled = false;
    void refetchRef.current().then((result) => {
      if (!cancelled) setRead(result.isError ? "error" : "ready");
    });
    return () => {
      cancelled = true;
    };
  }, [open, hasPackage]);

  const fresh = read === "ready" && Boolean(states.data);

  // Defaults once per opening, from fresh values: tick bills still unset; leave
  // ones that already differ unticked. A later refetch (window focus) must not
  // undo what the user ticked.
  useEffect(() => {
    if (!open || !fresh || initializedRef.current) return;
    initializedRef.current = true;
    const next = new Set<string>();
    for (const member of others) {
      const state = member.id ? states.data?.get(member.id) : undefined;
      if (state && isUnsetFieldValue(state[field]) && !isUnsetFieldValue(valueFor(state[field]))) {
        next.add(state.id);
      }
    }
    setSelected(next);
    // valueFor reads `value` and the removed departments, both set per opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, fresh, others, states.data, field, value]);

  if (!change) return null;

  const trackedOthers = others.filter((member) => member.id);
  const failed = read === "error";
  const waiting = applyToPackage && (packageLoading || (hasPackage && !fresh && !failed));
  // A failed read cannot show conflicts, so nothing beyond this bill is saved.
  const packageTargets = applyToPackage && fresh ? [...selected] : [];
  const targetIds = [billId, ...packageTargets];
  // A bill already set to something else is left alone unless ticked, so
  // "all n bills" would overstate what Save does.
  const someDiffer =
    fresh &&
    trackedOthers.some((member) => {
      const current = states.data?.get(member.id!)?.[field] ?? null;
      return !isUnsetFieldValue(current) && !sameFieldValue(current, valueFor(current));
    });

  const handleSave = () => {
    const done = () => {
      toast.success(
        targetIds.length === 1
          ? `Saved on ${billNumber}.`
          : `Saved on ${targetIds.length} bills in the package.`
      );
      onOpenChange(false);
    };
    // One statement for the whole package, so it all saves or none of it does.
    const departmentsByBill =
      change.field === "departments" && removedHere.length > 0
        ? Object.fromEntries(
            targetIds.map((id) => [
              id,
              id === billId
                ? change.value
                : (valueFor(states.data?.get(id)?.departments ?? null) as string[]),
            ])
          )
        : undefined;
    save.mutate(
      { billIds: targetIds, patch: { [change.field]: change.value }, departmentsByBill },
      { onSuccess: done }
    );
  };

  const toggle = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    // Not dismissable while the package save runs, so the Department list
    // behind it cannot be opened for a second edit before the save lands.
    <Dialog open={open} onOpenChange={(next) => !save.isPending && onOpenChange(next)}>
      <DialogContent
        className="sm:max-w-lg"
        // The feed card around a trigger opens the bill on click and Enter;
        // portal events still bubble to it through React.
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>
            {isUnsetFieldValue(value)
              ? `Clear ${field} on ${billNumber}`
              : `Set ${field} to ${valueLabel(field, value, labelFor)} on ${billNumber}`}
          </DialogTitle>
          <DialogDescription>
            {pkg
              ? `${billNumber} is tie-barred with ${others.length} other ${others.length === 1 ? "bill" : "bills"}. They only pass together.`
              : `${billNumber} is tie-barred with other bills. They only pass together.`}
          </DialogDescription>
          {removedHere.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {removedHere.map(labelFor).join(", ")}{" "}
              {removedHere.length === 1 ? "was" : "were"} removed from the department list, so{" "}
              {removedHere.length === 1 ? "it stays" : "they stay"} only on the bills that already
              have {removedHere.length === 1 ? "it" : "them"}.
            </p>
          )}
        </DialogHeader>

        <label className="flex items-center gap-2 rounded-md border px-3 py-2 cursor-pointer">
          <Checkbox
            checked={applyToPackage}
            onCheckedChange={(checked) => setApplyToPackage(checked === true)}
          />
          <span className="text-sm font-medium">
            {someDiffer
              ? "Apply to the bills that are not set yet. Tick a bill below to replace its current value."
              : pkg
                ? `Apply to all ${trackedOthers.length + 1} bills in this package`
                : "Apply to all bills in this package"}
          </span>
        </label>

        {applyToPackage && (
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border p-2">
            {waiting ? (
              <div className="flex items-center gap-2 p-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading the package…
              </div>
            ) : failed ? (
              <p className="p-2 text-sm text-destructive">
                Could not load the other bills in this package. Saving changes {billNumber} only.
              </p>
            ) : others.length === 0 ? (
              <p className="p-2 text-sm text-muted-foreground">
                No other bill in this package is in the tracker. Saving changes {billNumber} only.
              </p>
            ) : (
              others.map((member) => {
                const state = member.id ? states.data?.get(member.id) : undefined;
                if (!member.id || !state) {
                  return (
                    <div
                      key={member.key}
                      className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground"
                    >
                      <span className="w-4" />
                      <span className="font-medium">{member.key}</span>
                      <span className="text-xs">Not in the tracker</span>
                    </div>
                  );
                }
                const current = state[field];
                const target = valueFor(current);
                const same = sameFieldValue(current, target);
                const conflict = !same && !isUnsetFieldValue(current);
                const checked = selected.has(state.id);
                return (
                  <label
                    key={member.key}
                    className={cn(
                      "flex items-start gap-2 rounded px-2 py-1.5 text-sm",
                      same ? "cursor-default opacity-70" : "cursor-pointer hover:bg-muted/50",
                      conflict && "bg-amber-50"
                    )}
                  >
                    <Checkbox
                      className="mt-0.5"
                      checked={same || checked}
                      disabled={same}
                      onCheckedChange={(next) => toggle(state.id, next === true)}
                      aria-label={`Apply to ${state.billNumber}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{state.billNumber}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {same
                          ? `Already ${valueLabel(field, target, labelFor)}`
                          : conflict
                            ? checked
                              ? `${valueLabel(field, current, labelFor)} → ${valueLabel(field, target, labelFor)}`
                              : `Currently ${valueLabel(field, current, labelFor)}. Tick to change it.`
                            : isUnsetFieldValue(target)
                              ? "Not set"
                              : `Not set → ${valueLabel(field, target, labelFor)}`}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground" title={state.shortTitle}>
                        {state.shortTitle}
                      </span>
                    </span>
                  </label>
                );
              })
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={save.isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={save.isPending || waiting}>
            {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {targetIds.length === 1 ? `Save on ${billNumber}` : `Save on ${targetIds.length} bills`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useRef } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { DepartmentMultiSelect } from "@/components/feed/DepartmentMultiSelect";
import { useDepartmentSuggestion } from "@/hooks/useDepartmentSuggestion";
import { useDepartments } from "@/hooks/useDepartments";
import type { BillDepartment } from "@/data/bills";
import { cn } from "@/lib/utils";

const DOUBLE_CLICK_MS = 800;

interface DepartmentSuggestionProps {
  billId: string;
  /** Shown only while the bill has no department. */
  hasDepartment: boolean;
  /** A save is running; Accept and Edit wait for it. */
  saving: boolean;
  /** Saves through the bill's own department path (with the tie-bar offer). */
  onSave: (departments: BillDepartment[]) => void;
  className?: string;
}

/**
 * AI department suggestion under the Department control (PIP-1526). The AI
 * only suggests. Accept saves the suggested departments; Edit opens the
 * department list with them already ticked. Either save goes through the
 * normal department save, and a database trigger records whether the person
 * kept the suggestion or changed it. Any error hides the card, and so does a
 * suggestion naming a department archived since (it is asked for again).
 */
export function DepartmentSuggestion({
  billId,
  hasDepartment,
  saving,
  onSave,
  className,
}: DepartmentSuggestionProps) {
  const { data, isFetching, isError, refetch } = useDepartmentSuggestion(billId, !hasDepartment);
  const { labelFor, isRemoved, sort } = useDepartments();
  // A fast double-click lands before `saving` turns true. A short window,
  // not a flag held until the save ends: a cancelled tie-bar dialog never
  // starts a save, and Accept must work again after it.
  const lastSaveAtRef = useRef(0);

  // A suggestion that names a department archived since it was made is
  // stale. Accepting only the rest would be recorded as an edit, because the
  // database compares against the whole stored suggestion. Ask again
  // instead: the API makes a new one when the department list has changed.
  const stale = (data?.departments ?? []).some((slug) => isRemoved(slug));
  const refetchedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!stale || !data || refetchedForRef.current === data.id) return;
    refetchedForRef.current = data.id;
    void refetch();
  }, [stale, data, refetch]);

  if (hasDepartment || isError) return null;

  // Also while refetching, so a suggestion cached before the bill's
  // departments were cleared is not shown again for a moment.
  if (isFetching) {
    return (
      <p className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        Suggesting a department…
      </p>
    );
  }

  if (!data || data.outcome || stale || data.departments.length === 0) return null;
  const suggested = sort(data.departments);

  const reasons = (data.reasons ?? []).filter((item) => suggested.includes(item.slug) && item.reason);
  const save = (next: BillDepartment[]) => {
    const now = Date.now();
    if (now - lastSaveAtRef.current < DOUBLE_CLICK_MS) return;
    lastSaveAtRef.current = now;
    onSave(next);
  };
  const saveEdited = (next: BillDepartment[]) => {
    if (next.length === 0) {
      toast.info("Pick at least one department, or press Esc to close the list without saving.");
      return;
    }
    save(next);
  };

  return (
    <div
      className={cn("space-y-2 rounded-lg border border-sky-200 bg-sky-50/80 p-3", className)}
      aria-label="AI department suggestion"
    >
      <p className="flex items-start gap-2 text-sm">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" aria-hidden />
        <span>
          <span className="text-muted-foreground">AI suggests: </span>
          <span className="font-medium">{suggested.map((slug) => labelFor(slug)).join(", ")}</span>
        </span>
      </p>
      {reasons.length > 0 && (
        <ul className="space-y-0.5 pl-6 text-xs text-muted-foreground">
          {reasons.map((item) => (
            <li key={item.slug}>
              {suggested.length > 1 && `${labelFor(item.slug)}: `}
              {item.reason}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2 pl-6">
        <Button
          type="button"
          size="sm"
          className="h-8 px-3 text-xs"
          disabled={saving}
          onClick={() => save(suggested)}
        >
          Accept
        </Button>
        <DepartmentMultiSelect
          value={suggested}
          triggerLabel="Edit"
          placeholder="Edit"
          disabled={saving}
          modal
          className="h-8 w-28 text-xs"
          onChange={saveEdited}
        />
      </div>
    </div>
  );
}

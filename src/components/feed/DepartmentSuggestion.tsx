import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DepartmentMultiSelect } from "@/components/feed/DepartmentMultiSelect";
import { useDepartmentSuggestion } from "@/hooks/useDepartmentSuggestion";
import { useDepartments } from "@/hooks/useDepartments";
import type { BillDepartment } from "@/data/bills";
import { cn } from "@/lib/utils";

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
 * kept the suggestion or changed it. Any error hides the card.
 */
export function DepartmentSuggestion({
  billId,
  hasDepartment,
  saving,
  onSave,
  className,
}: DepartmentSuggestionProps) {
  const { data, isLoading } = useDepartmentSuggestion(billId, !hasDepartment);
  const { labelFor, isRemoved, sort } = useDepartments();

  if (hasDepartment) return null;

  if (isLoading) {
    return (
      <p className={cn("flex items-center gap-2 text-xs text-muted-foreground", className)}>
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
        Suggesting a department…
      </p>
    );
  }

  // A department archived since the suggestion was made is not offered.
  const suggested = sort((data?.departments ?? []).filter((slug) => !isRemoved(slug)));
  if (!data || data.outcome || suggested.length === 0) return null;

  const reasons = (data.reasons ?? []).filter((item) => suggested.includes(item.slug) && item.reason);
  const saveEdited = (next: BillDepartment[]) => {
    if (next.length > 0) onSave(next);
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
          onClick={() => onSave(suggested)}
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

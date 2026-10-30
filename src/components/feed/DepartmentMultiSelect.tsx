import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import {
  DEPARTMENT_LABELS,
  DEPARTMENT_OPTIONS,
  normalizeDepartments,
  sameFieldValue,
  type BillDepartment,
} from "@/data/bills";

interface DepartmentMultiSelectProps {
  value: BillDepartment[];
  /**
   * Called once when the list closes with a different set, in taxonomy order.
   * One call, not one per tick: a save can open the apply-to-package dialog,
   * and a filter change runs a feed query.
   */
  onChange: (next: BillDepartment[]) => void;
  /** Shown when nothing is picked. */
  placeholder: string;
  /** Classes for the trigger, to match the Select next to it. */
  className?: string;
  /** Set while a save is running, so a second edit cannot start from the old set. */
  disabled?: boolean;
  /**
   * Keep the ticks if the list unmounts while open. Only right when `onChange`
   * is safe to call during teardown: a filter's `onChange` writes the URL, which
   * on a Back press would send the user back to the page they just left.
   */
  commitOnUnmount?: boolean;
}

function departmentLabels(departments: BillDepartment[]): string {
  return departments.map((department) => DEPARTMENT_LABELS[department]).join(", ");
}

/**
 * Pick any number of the nine departments. Done, or a click outside, keeps the
 * ticks; Esc closes the list without them. Focus loops inside the open list,
 * so Done is how a keyboard user confirms.
 */
export function DepartmentMultiSelect({
  value,
  onChange,
  placeholder,
  className,
  disabled = false,
  commitOnUnmount = false,
}: DepartmentMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<BillDepartment[]>(value);
  const discardRef = useRef(false);
  // Closed, it shows the saved value, so a pick cancelled in the package
  // dialog or a failed save snaps back.
  const shown = open ? draft : value;

  const handleOpenChange = (next: boolean) => {
    if (next && disabled) return;
    if (next) {
      setDraft(value);
      discardRef.current = false;
    } else if (!discardRef.current && !sameFieldValue(draft, value)) {
      onChange(draft);
    }
    setOpen(next);
  };

  // The list can unmount while open (Back closes the bill panel under it).
  // With `commitOnUnmount`, keep the ticks then too, as closing the list would;
  // without it, an unconfirmed draft is dropped.
  const latestRef = useRef({ open, draft, value, onChange });
  latestRef.current = { open, draft, value, onChange };
  useEffect(() => {
    if (!commitOnUnmount) return;
    const latest = latestRef;
    const discard = discardRef;
    return () => {
      const { open, draft, value, onChange } = latest.current;
      if (open && !discard.current && !sameFieldValue(draft, value)) onChange(draft);
    };
  }, [commitOnUnmount]);

  const toggle = (department: BillDepartment, checked: boolean) =>
    setDraft((current) =>
      normalizeDepartments(
        checked ? [...current, department] : current.filter((item) => item !== department)
      )
    );

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          // Not `disabled`: that would drop keyboard focus from the field the
          // list just returned it to.
          aria-disabled={disabled || undefined}
          title={shown.length > 0 ? departmentLabels(shown) : undefined}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
            className
          )}
        >
          <span className={cn("truncate", shown.length === 0 && "text-muted-foreground")}>
            {shown.length === 0
              ? placeholder
              : shown.length > 2
                ? `${shown.length} departments`
                : departmentLabels(shown)}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[12rem] p-1"
        // Radix calls this before it closes the list.
        onEscapeKeyDown={() => {
          discardRef.current = true;
        }}
      >
        <div role="group" aria-label="Departments">
          {DEPARTMENT_OPTIONS.map(({ value: department, label }) => (
            <label
              key={department}
              className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
            >
              <Checkbox
                checked={shown.includes(department)}
                onCheckedChange={(checked) => toggle(department, checked === true)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
        <div className="mt-1 flex items-center justify-between gap-2 border-t px-1 pt-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs text-muted-foreground"
            disabled={shown.length === 0}
            onClick={() => setDraft([])}
          >
            Clear
          </Button>
          <Button
            type="button"
            size="sm"
            className="h-8 px-3 text-xs"
            onClick={() => handleOpenChange(false)}
          >
            Done
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BillRef } from "@/lib/billTabs";

interface BillTabStripProps {
  tabs: BillRef[];
  activeId: string | null;
  onSelect: (billId: string) => void;
  onClose: (billId: string) => void;
}

/** The bills open in the New UI bill view, one tab each (PIP-1708). */
export function BillTabStrip({ tabs, activeId, onSelect, onClose }: BillTabStripProps) {
  // Closing a tab removes the button that had focus; the tab now shown takes it.
  const stripRef = useRef<HTMLDivElement>(null);
  const focusActiveRef = useRef(false);
  useEffect(() => {
    if (!focusActiveRef.current) return;
    focusActiveRef.current = false;
    stripRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  }, [activeId, tabs]);

  return (
    // Room on the right for the dialog's own close button.
    <div
      ref={stripRef}
      role="tablist"
      aria-label="Open bills"
      className="flex h-11 shrink-0 items-end gap-1 overflow-x-auto border-b bg-muted/40 pl-2 pr-12 pt-1.5"
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        const label = tab.billNumber || "Bill";
        return (
          <div
            key={tab.id}
            className={cn(
              "group flex h-full shrink-0 items-center rounded-t-md border border-b-0 text-sm transition-colors",
              active
                ? "border-border bg-background font-medium text-foreground"
                : "border-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              title={tab.title || undefined}
              onClick={() => onSelect(tab.id)}
              className="h-full whitespace-nowrap rounded-tl-md pl-3 pr-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              {label}
            </button>
            <button
              type="button"
              aria-label={`Close ${label}`}
              title={`Close ${label}`}
              onClick={() => {
                focusActiveRef.current = true;
                onClose(tab.id);
              }}
              className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-sm opacity-60 hover:bg-muted hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

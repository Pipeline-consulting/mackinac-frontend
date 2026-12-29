import { cn } from "@/lib/utils";
import type { BillRef } from "@/lib/billTabs";

interface BillRecentListProps {
  bills: BillRef[];
  activeId: string | null;
  onSelect: (billId: string) => void;
  className?: string;
}

/** The bills seen most recently, beside the New UI bill view (PIP-1708). */
export function BillRecentList({ bills, activeId, onSelect, className }: BillRecentListProps) {
  return (
    <nav
      aria-label="Recent bills"
      className={cn("w-56 shrink-0 flex-col border-r bg-muted/30", className)}
    >
      <h3 className="shrink-0 px-4 pb-2 pt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Recent bills
      </h3>
      {bills.length === 0 ? (
        <p className="px-4 text-xs text-muted-foreground">Bills you open show up here.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {bills.map((bill) => {
            const active = bill.id === activeId;
            return (
              <li key={bill.id}>
                <button
                  type="button"
                  aria-current={active ? "true" : undefined}
                  onClick={() => onSelect(bill.id)}
                  className={cn(
                    "block w-full rounded-md px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "bg-secondary" : "hover:bg-secondary/60"
                  )}
                >
                  <span className="block text-sm font-medium text-shakespeare-600">
                    {bill.billNumber || "Bill"}
                  </span>
                  {bill.title && (
                    <span className="line-clamp-2 text-xs leading-snug text-muted-foreground">
                      {bill.title}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

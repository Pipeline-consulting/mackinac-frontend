import { useState } from "react";
import { Link2 } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { TieBarPackage } from "@/lib/tieBars";

interface TieBarBadgeProps {
  billId: string;
  pkg: TieBarPackage;
  onOpenBill: (billId: string) => void;
}

/**
 * "Tie-barred (n)" on a feed card (PIP-1316), n being the whole package, the
 * same count bill detail and the apply dialog show. A click lists the other
 * bills as links; there is no hover tooltip, so the names show once, in one
 * style. Events stop here so the card does not also open the bill underneath.
 */
export function TieBarBadge({ billId, pkg, onOpenBill }: TieBarBadgeProps) {
  const [open, setOpen] = useState(false);
  const others = pkg.members.filter((member) => member.id !== billId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Link2 className="h-2.5 w-2.5" />
          Tie-barred ({pkg.members.length})
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-64 p-3"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <p className="text-xs font-semibold">Tie-barred package</p>
        <p className="mb-2 text-[11px] text-muted-foreground">
          This bill and {others.length} other {others.length === 1 ? "bill" : "bills"} only take
          effect together.
        </p>
        <ul className="max-h-56 space-y-0.5 overflow-y-auto">
          {others.map((member) => (
            <li key={member.key}>
              {member.id ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenBill(member.id!);
                  }}
                  className="w-full rounded px-1.5 py-1 text-left text-xs font-medium text-shakespeare-600 hover:bg-muted hover:underline"
                >
                  {member.key}
                </button>
              ) : (
                <span className="block px-1.5 py-1 text-xs text-muted-foreground">
                  {member.key} · not in the tracker
                </span>
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

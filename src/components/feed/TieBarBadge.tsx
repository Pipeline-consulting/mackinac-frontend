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
 * "Tie-barred (n)" on a feed card (PIP-1316). Hover names the other bills;
 * a click lists them as links. Events stop here so the card does not also
 * open the bill underneath.
 */
export function TieBarBadge({ billId, pkg, onOpenBill }: TieBarBadgeProps) {
  const [open, setOpen] = useState(false);
  const others = pkg.members.filter((member) => member.id !== billId);
  const names = others.map((member) => member.key).join(", ");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={`Tie-barred with ${names}`}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700 hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Link2 className="h-2.5 w-2.5" />
          Tie-barred ({others.length})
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
          These bills only take effect together.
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

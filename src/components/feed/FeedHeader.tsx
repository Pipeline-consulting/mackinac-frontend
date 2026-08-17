import { formatCycleLabel } from "@/data/bills";

interface FeedHeaderProps {
  cycle: string;
}

export function FeedHeader({ cycle }: FeedHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Bill Tracker</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Michigan Legislature · {formatCycleLabel(cycle)} session
        </p>
      </div>
      <span className="text-xs font-medium px-3 py-1 rounded-full border bg-muted/50 uppercase tracking-wide">
        {formatCycleLabel(cycle)} Session
      </span>
    </div>
  );
}

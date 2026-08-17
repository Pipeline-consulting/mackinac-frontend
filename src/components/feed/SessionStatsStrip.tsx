import { useEffect, useState } from "react";

import type { BillFeedStats } from "@/data/bills";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export type SessionStatKey = "tracked" | "positioned" | "high_priority";

interface SessionStatsStripProps {
  stats?: BillFeedStats;
  isLoading?: boolean;
  active?: SessionStatKey | null;
  onSelect: (key: SessionStatKey) => void;
}

function useCountUp(target: number, enabled: boolean) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setValue(target);
      return;
    }

    let frame = 0;
    const duration = 500;
    const start = performance.now();
    const from = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) * (1 - t);
      setValue(Math.round(from + (target - from) * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, enabled]);

  return value;
}

function StatPill({
  label,
  value,
  active,
  onClick,
  animate,
}: {
  label: string;
  value: number;
  active: boolean;
  onClick: () => void;
  animate: boolean;
}) {
  const displayed = useCountUp(value, animate);

  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-lg border bg-card px-3 py-2.5 text-left transition-colors",
        "hover:border-primary/40 hover:bg-muted/40",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active && "border-primary bg-primary/5 ring-1 ring-primary/30"
      )}
    >
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-lg font-semibold tabular-nums">
        {displayed.toLocaleString()}
      </p>
    </button>
  );
}

export function SessionStatsStrip({
  stats,
  isLoading,
  active = null,
  onSelect,
}: SessionStatsStripProps) {
  const [animate, setAnimate] = useState(false);

  useEffect(() => {
    if (!stats || isLoading) return;
    setAnimate(true);
    const id = window.setTimeout(() => setAnimate(false), 600);
    return () => window.clearTimeout(id);
  }, [stats?.totalTracked, stats?.totalPositioned, stats?.totalHighPriority, isLoading]);

  if (isLoading || !stats) {
    return (
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[60px] rounded-lg" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-3 gap-3">
      <StatPill
        label="Bills tracked"
        value={stats.totalTracked}
        active={active === "tracked"}
        onClick={() => onSelect("tracked")}
        animate={animate}
      />
      <StatPill
        label="Positioned"
        value={stats.totalPositioned}
        active={active === "positioned"}
        onClick={() => onSelect("positioned")}
        animate={animate}
      />
      <StatPill
        label="High priority"
        value={stats.totalHighPriority}
        active={active === "high_priority"}
        onClick={() => onSelect("high_priority")}
        animate={animate}
      />
    </div>
  );
}

import { useElapsedTimer } from "@/hooks/useElapsedTimer";

interface StreamingTimerProps {
  isRunning: boolean;
}

export function StreamingTimer({ isRunning }: StreamingTimerProps) {
  const elapsed = useElapsedTimer(isRunning);

  if (!isRunning) return null;

  return (
    <div className="flex h-8 items-center gap-1.5">
      <span className="text-muted-foreground text-sm leading-none tabular-nums">{elapsed}s</span>
    </div>
  );
}

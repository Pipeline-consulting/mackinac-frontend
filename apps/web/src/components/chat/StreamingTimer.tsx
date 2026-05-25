import { useElapsedTimer } from "@/hooks/useElapsedTimer";

interface StreamingTimerProps {
  isRunning: boolean;
}

export function StreamingTimer({ isRunning }: StreamingTimerProps) {
  const elapsed = useElapsedTimer(isRunning);

  if (!isRunning) return null;

  return (
    <span className="text-muted-foreground text-sm tabular-nums">{elapsed}s</span>
  );
}

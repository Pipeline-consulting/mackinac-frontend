import { useElapsedTimer } from "@/hooks/useElapsedTimer";
import { Clock } from "lucide-react";

interface StreamingTimerProps {
  isRunning: boolean;
}

export function StreamingTimer({ isRunning }: StreamingTimerProps) {
  const elapsed = useElapsedTimer(isRunning);

  if (!isRunning) return null;

  return (
    <div className="flex items-center gap-1.5">
      <Clock className="h-3.5 w-3.5 text-muted-foreground animate-pulse" />
      <span className="text-muted-foreground text-sm tabular-nums">{elapsed}s</span>
    </div>
  );
}

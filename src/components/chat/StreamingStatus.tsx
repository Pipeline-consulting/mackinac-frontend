import { Check } from "lucide-react";
import { useElapsedSeconds } from "@/hooks/useElapsedSeconds";
import { stillWorkingHint } from "@/utils/streamStatus";

interface StreamingStatusProps {
  /** The steps so far, oldest first; the last is the current one (see addStreamStep). */
  steps?: readonly string[];
  /** When the wait began (ms since epoch), so the count survives a remount. */
  startedAt?: number;
  /** What it says before any step arrives. */
  label?: string;
  /** False where nothing is searched, so the long-wait line does not mention sources. */
  searching?: boolean;
  /** Only the current step, for under an answer's text. */
  compact?: boolean;
}

/** Done steps shown above the current one. */
const SHOWN_DONE_STEPS = 3;

/**
 * The wait for an answer (PIP-425): what the chat is doing now, the steps it
 * has finished, how long it has been, and, on a long wait, that it is still
 * working.
 */
export function StreamingStatus({
  steps = [],
  startedAt,
  label = "Working on your question",
  searching = true,
  compact = false,
}: StreamingStatusProps) {
  const seconds = useElapsedSeconds(startedAt);
  const current = steps[steps.length - 1] ?? label;
  const doneFrom = Math.max(0, steps.length - 1 - SHOWN_DONE_STEPS);
  const done = compact ? [] : steps.slice(doneFrom, -1);
  const hint = stillWorkingHint(seconds, searching);

  return (
    <div className="space-y-1 text-sm">
      {done.map((step, i) => (
        <div key={`${doneFrom + i}-${step}`} className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Check className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
          <span>{step}</span>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
        </span>
        <span role="status" className={compact ? "text-muted-foreground" : "text-foreground"}>
          {current}…
        </span>
        <span className="text-xs text-muted-foreground tabular-nums" aria-hidden="true">
          {seconds}s
        </span>
      </div>
      {hint && (
        <p role="status" className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

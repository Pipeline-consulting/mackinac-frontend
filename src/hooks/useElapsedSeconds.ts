import { useEffect, useState } from "react";

/** How often the count is checked. An interval keeps going in a busy or hidden tab, where animation frames pause. */
const TICK_MS = 250;

const secondsSince = (start: number) => Math.max(0, Math.floor((Date.now() - start) / 1000));

/**
 * Whole seconds since `startedAt` (ms since epoch), or since the component
 * mounted. It starts from the real count, so a remount mid-wait does not show
 * 0s first, and it re-renders only when the second changes.
 */
export function useElapsedSeconds(startedAt?: number): number {
  const [mountedAt] = useState(() => Date.now());
  const start = startedAt ?? mountedAt;
  const [seconds, setSeconds] = useState(() => secondsSince(start));

  useEffect(() => {
    const tick = () => setSeconds(secondsSince(start));
    tick();
    const id = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(id);
  }, [start]);

  return seconds;
}

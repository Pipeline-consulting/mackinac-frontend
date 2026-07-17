import { useEffect, useRef } from "react";

const POLL_INTERVAL_MS = 2000;

// Polls `sync(projectId)` every 2s while the given project is open and the
// tab is visible. Pauses while the tab is hidden and does one immediate sync
// on returning, so a resource saved elsewhere (extension, another tab,
// automation) shows up without navigating away and back.
export function useResourcePolling(
  projectId: string | undefined,
  sync: (projectId: string) => Promise<void>
) {
  const syncRef = useRef(sync);
  syncRef.current = sync;

  useEffect(() => {
    if (!projectId) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;

    const poll = () => {
      void syncRef.current(projectId);
    };

    const startPolling = () => {
      if (intervalId) return;
      intervalId = setInterval(poll, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        poll();
        startPolling();
      }
    };

    if (!document.hidden) startPolling();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [projectId]);
}

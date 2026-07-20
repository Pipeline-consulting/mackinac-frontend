import { useEffect, useRef } from "react";

// Syncs once on mount, and again whenever the tab becomes visible or the
// window regains focus, so resources saved elsewhere (browser extension,
// another tab) show up without a page reload — without polling on an
// interval in the background.
export function useResourceSync(
  projectId: string | undefined,
  sync: (projectId: string) => Promise<void>
) {
  const syncRef = useRef(sync);
  syncRef.current = sync;

  useEffect(() => {
    if (!projectId) return;

    const runSync = () => {
      void syncRef.current(projectId);
    };

    runSync();

    const handleVisibilityChange = () => {
      if (!document.hidden) runSync();
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", runSync);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", runSync);
    };
  }, [projectId]);
}

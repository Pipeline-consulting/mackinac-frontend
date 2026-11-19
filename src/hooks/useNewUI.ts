import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { canSeeNewUI } from "../lib/newUI";

/**
 * New UI flag (PIP-1565). Users whose email is in VITE_NEW_UI_EMAILS see a
 * "New UI" switch in Settings -> Account; everyone else never sees the switch
 * or the new UI.
 *
 * Usage: `const { enabled } = useNewUI(); return enabled ? <New /> : <Current />;`
 *
 * The switch is per user and per browser (localStorage), off by default.
 */
const EVENT = "new-ui-change";

function storageKey(userId: string) {
  return `new-ui:${userId}`;
}

function readChoice(userId: string | undefined): boolean {
  if (!userId) return false;
  try {
    return window.localStorage.getItem(storageKey(userId)) === "on";
  } catch {
    return false;
  }
}

export function useNewUI() {
  const { user } = useAuth();
  const userId = user?.id;
  const canSeeToggle = canSeeNewUI(user);
  const [choice, setChoice] = useState(() => readChoice(userId));

  useEffect(() => {
    setChoice(readChoice(userId));
    // Keep every component and tab using the hook in sync.
    const sync = () => setChoice(readChoice(userId));
    window.addEventListener("storage", sync);
    window.addEventListener(EVENT, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(EVENT, sync);
    };
  }, [userId]);

  const setEnabled = useCallback(
    (next: boolean) => {
      if (!userId) return;
      setChoice(next);
      try {
        if (next) {
          window.localStorage.setItem(storageKey(userId), "on");
        } else {
          window.localStorage.removeItem(storageKey(userId));
        }
        window.dispatchEvent(new Event(EVENT));
      } catch {
        // Storage blocked (private window etc.): keep the choice for this component only.
      }
    },
    [userId]
  );

  return { canSeeToggle, enabled: canSeeToggle && choice, setEnabled };
}

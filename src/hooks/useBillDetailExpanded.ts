import { useCallback, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { readExpandedPreference, writeExpandedPreference } from "@/lib/billDetailView";

/** Whether this user last chose the larger bill view (PIP-1319). */
export function useBillDetailExpanded() {
  const { user } = useAuth();
  const userId = user?.id;
  const [expanded, setExpanded] = useState(() =>
    userId ? readExpandedPreference(window.localStorage, userId) : false
  );

  const choose = useCallback(
    (next: boolean) => {
      setExpanded(next);
      if (userId) writeExpandedPreference(window.localStorage, userId, next);
    },
    [userId]
  );

  return [expanded, choose] as const;
}

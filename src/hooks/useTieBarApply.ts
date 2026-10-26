import { useCallback, useEffect, useMemo, useState } from "react";
import type { TieBarChange } from "@/components/feed/TieBarApplyDialog";
import { parseTieBarRefs, type TieBarPackage } from "@/lib/tieBars";

interface UseTieBarApplyInput {
  billId: string;
  /** The bill's full title: its own tie-bar clause shows it is in a package before packages load. */
  title: string;
  pkg: TieBarPackage | undefined;
  /** useTieBarPackages(...).pending */
  packagesPending: boolean;
}

/**
 * Whether a position, priority or department change on this bill goes
 * straight to the bill or through the apply-to-package dialog (PIP-1316).
 * Shared by the feed card and bill detail so the two cannot drift.
 */
export function useTieBarApply({ billId, title, pkg, packagesPending }: UseTieBarApplyInput) {
  const [change, setChange] = useState<TieBarChange | null>(null);
  // A change made before packages loaded on a bill with no clause of its own:
  // only other titles can say whether it is in a package, so it waits.
  const [queued, setQueued] = useState<{
    change: TieBarChange;
    saveThisBillOnly: () => void;
  } | null>(null);
  useEffect(() => {
    setChange(null);
    setQueued(null);
  }, [billId]);

  const hasOwnClause = useMemo(() => parseTieBarRefs(title).length > 0, [title]);
  const inPackage = Boolean(pkg?.members.some((member) => member.id && member.id !== billId));
  // Before the session's packages arrive, the bill's own clause is enough to
  // know it has a package; the dialog waits for it instead of saving one bill.
  const packageLoading = !pkg && packagesPending && hasOwnClause;
  const offersPackage = inPackage || packageLoading;

  const request = useCallback(
    (next: TieBarChange, saveThisBillOnly: () => void) => {
      if (offersPackage) {
        // After the menu or select has closed: a dialog opened while Radix is
        // still closing it can leave the page unclickable.
        setTimeout(() => setChange(next), 0);
        return;
      }
      // A bill only named by another bill's clause (HB 4033 by HB 4034) has
      // nothing in its own title; until packages load it may still be in one.
      if (packagesPending) {
        setQueued({ change: next, saveThisBillOnly });
        return;
      }
      saveThisBillOnly();
    },
    [offersPackage, packagesPending]
  );

  // Packages resolved: a queued change goes to the dialog if the bill turned
  // out to be in a package, otherwise it saves as it would have. A failed
  // package load also ends here and saves the one bill.
  useEffect(() => {
    if (!queued || packagesPending) return;
    setQueued(null);
    if (inPackage) setChange(queued.change);
    else queued.saveThisBillOnly();
  }, [queued, packagesPending, inPackage]);

  return {
    offersPackage,
    request,
    dialog: {
      open: change !== null,
      onOpenChange: (open: boolean) => {
        if (!open) setChange(null);
      },
      change,
      pkg,
      packageLoading,
    },
  };
}

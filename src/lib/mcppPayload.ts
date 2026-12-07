import type { BillDepartment, BillPriority, McppPositionValue } from "../data/bills.ts";

export type McppPatch = {
  position?: McppPositionValue | null;
  priority?: BillPriority | null;
  /**
   * The bill's full set of departments; empty clears it. Already in taxonomy
   * order: the picker produces them that way and reads normalize them again.
   */
  departments?: BillDepartment[];
  isWatched?: boolean;
};

type McppPayload = {
  bill_id: string;
  set_at?: string;
  set_by?: string | null;
  position?: McppPositionValue | null;
  priority?: BillPriority | null;
  department?: BillDepartment[];
  is_watched?: boolean;
};

export function buildMcppPayload(
  billId: string,
  patch: McppPatch,
  userId: string | undefined,
  setAt: string,
  /**
   * The position saved on the bill now (null when none). Picking it again is
   * no change, so it keeps who set it and when.
   * shortcut: callers read it just before the write, so a change someone else
   * saves in between is missed; a trigger comparing old.position would close that.
   */
  currentPosition: McppPositionValue | null = null
): McppPayload {
  const payload: McppPayload = { bill_id: billId };
  // set_by / set_at are the "Position set by" stamp, so only a position change writes them.
  if (patch.position !== undefined && patch.position !== currentPosition) {
    payload.position = patch.position;
    // Without a user, the upsert would keep the last setter's name beside this save's time.
    if (!userId) throw new Error("Sign in required to set a position");
    payload.set_at = setAt;
    payload.set_by = userId;
  }
  if (patch.priority !== undefined) payload.priority = patch.priority;
  if (patch.departments !== undefined) {
    payload.department = patch.departments;
  }
  if (patch.isWatched !== undefined) {
    payload.is_watched = patch.isWatched;
  }
  return payload;
}

/** False when the payload holds only the bill id: nothing to save. */
export function hasMcppChanges(payload: McppPayload): boolean {
  return Object.keys(payload).length > 1;
}

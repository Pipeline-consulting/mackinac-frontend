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
  setAt: string
): McppPayload {
  const payload: McppPayload = { bill_id: billId };
  // set_by / set_at are the "Position set by" stamp, so only a position save sends them.
  // When the position does not change, the database keeps the earlier stamp
  // (mcpp_positions_keep_position_stamp).
  if (patch.position !== undefined) {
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

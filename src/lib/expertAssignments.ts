export type AssignmentState = "outstanding" | "responded";

const DAY_MS = 24 * 60 * 60 * 1000;

function localMidnight(time: number): number {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/**
 * Calendar days since `since`, in local time, never negative. Matches the
 * assignment date on the card: assigned yesterday is 1 day, whatever the hour.
 */
export function daysWaiting(since: string, now: number = Date.now()): number {
  const start = new Date(since).getTime();
  if (Number.isNaN(start)) return 0;
  // Rounded, so a daylight-saving day of 23 or 25 hours still counts as one.
  const days = Math.round((localMidnight(now) - localMidnight(start)) / DAY_MS);
  return Math.max(0, days);
}

/** True once the expert's email link has stopped working. */
export function isLinkExpired(expiresAt: string, now: number = Date.now()): boolean {
  const expires = new Date(expiresAt).getTime();
  return !Number.isNaN(expires) && expires <= now;
}

export function waitingLabel(days: number): string {
  if (days < 1) return "Waiting since today";
  return days === 1 ? "Waiting 1 day" : `Waiting ${days} days`;
}

interface SortableAssignment {
  state: AssignmentState;
  requestedAt: string;
  respondedAt: string | null;
}

/**
 * Outstanding first, longest-waiting at the top so the stalest one is seen
 * first. Answered ones follow, newest answer first.
 */
export function compareAssignments(a: SortableAssignment, b: SortableAssignment): number {
  if (a.state !== b.state) return a.state === "outstanding" ? -1 : 1;
  if (a.state === "outstanding") {
    return new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
  }
  const aAt = new Date(a.respondedAt ?? a.requestedAt).getTime();
  const bAt = new Date(b.respondedAt ?? b.requestedAt).getTime();
  return bAt - aAt;
}

export function countByState(rows: ReadonlyArray<{ state: AssignmentState }>) {
  let outstanding = 0;
  for (const row of rows) {
    if (row.state === "outstanding") outstanding += 1;
  }
  return { outstanding, responded: rows.length - outstanding };
}

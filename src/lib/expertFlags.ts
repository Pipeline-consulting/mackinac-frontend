export type FlagBlock = "assigned" | "flagged";

interface FlagTarget {
  id: string;
  email: string;
}

/**
 * Why an expert cannot be flagged on a bill, or null when they can. The
 * assigned expert is matched by the position row's roster id, by the live
 * request's roster id, and by its email: a one-off send has no roster id, and
 * a roster expert may be assigned under another id row. send-expert-flag runs
 * the same checks (sameEmail in _shared/expertEmailCommon.ts).
 */
export function flagBlock(input: {
  expert: FlagTarget;
  assignedExpertId: string | null | undefined;
  /** The roster id on the live request, if any. */
  requestExpertId?: string | null;
  assignedEmail: string | null | undefined;
  flaggedExpertIds: readonly string[];
}): FlagBlock | null {
  const { expert, assignedExpertId, requestExpertId, assignedEmail, flaggedExpertIds } =
    input;
  if (
    assignedExpertId === expert.id ||
    (requestExpertId != null && requestExpertId === expert.id) ||
    (assignedEmail != null &&
      assignedEmail.trim().toLowerCase() === expert.email.trim().toLowerCase())
  ) {
    return "assigned";
  }
  return flaggedExpertIds.includes(expert.id) ? "flagged" : null;
}

/**
 * The radar "seen" mark to keep: the later of the stored one and the newest
 * flag just shown. Both are server `flagged_at` values.
 */
export function nextSeenMark(
  stored: string | null,
  newest: string | null | undefined
): string | null {
  const newestTime = newest ? Date.parse(newest) : NaN;
  if (Number.isNaN(newestTime)) return stored;
  const storedTime = stored ? Date.parse(stored) : NaN;
  if (Number.isNaN(storedTime)) return newest ?? null;
  return newestTime >= storedTime ? newest ?? null : stored;
}

/**
 * With no seen mark (a new browser, or cleared storage) only flags from the
 * last two weeks count as new, so old flags the expert already read elsewhere
 * do not light up the badge.
 */
export const FIRST_VISIT_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;

/** The point after which a flag counts as new on the badge and the radar. */
export function newSince(mark: string | null, now: number): string {
  return mark ?? new Date(now - FIRST_VISIT_WINDOW_MS).toISOString();
}

/** The nav badge: a count, capped so it never outgrows the icon. */
export function badgeLabel(count: number): string {
  return count > 9 ? "9+" : String(count);
}

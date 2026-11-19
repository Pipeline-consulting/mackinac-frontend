/** Admins manage shared settings, such as the Bill Tracker expert roster (PIP-1518). */
export function isAdmin(user?: { roles?: string[] | null } | null): boolean {
  return Boolean(user?.roles?.includes("admin"));
}

export function canAccessBillTracker(
  user?: { email?: string | null; roles?: string[] | null } | null
): boolean {
  return Boolean(user?.roles?.includes("bill_tracker"));
}

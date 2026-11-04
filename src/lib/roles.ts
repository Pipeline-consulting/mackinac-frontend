export function canAccessBillTracker(
  user?: { email?: string | null; roles?: string[] | null } | null
): boolean {
  return Boolean(user?.roles?.includes("bill_tracker"));
}

export function canAccessBillTracker(
  user?: { roles?: string[] } | null
): boolean {
  const roles = user?.roles ?? [];
  return roles.includes("admin") || roles.includes("bill_tracker");
}

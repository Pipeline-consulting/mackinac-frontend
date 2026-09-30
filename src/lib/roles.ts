const MACKINAC_EMAIL_DOMAIN = "mackinac.org";

export function isMackinacOrgEmail(email?: string | null): boolean {
  if (!email) return false;
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  return email.slice(at + 1).trim().toLowerCase() === MACKINAC_EMAIL_DOMAIN;
}

export function canAccessBillTracker(
  user?: { email?: string | null; roles?: string[] | null } | null
): boolean {
  if (isMackinacOrgEmail(user?.email)) return true;
  return Boolean(user?.roles?.includes("bill_tracker"));
}

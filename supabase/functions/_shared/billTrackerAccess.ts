const MACKINAC_EMAIL_DOMAIN = "mackinac.org";

export function isMackinacOrgEmail(email?: string | null): boolean {
  if (!email) return false;
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  return email.slice(at + 1).trim().toLowerCase() === MACKINAC_EMAIL_DOMAIN;
}

export async function userCanAccessBillTracker(
  supabaseClient: { from: (table: string) => any },
  user: { id: string; email?: string | null }
): Promise<boolean> {
  if (isMackinacOrgEmail(user.email)) return true;
  const { data, error } = await supabaseClient
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "bill_tracker")
    .limit(1);
  if (error) throw error;
  return Boolean(data && data.length > 0);
}

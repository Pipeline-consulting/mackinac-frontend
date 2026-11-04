export async function userCanAccessBillTracker(
  supabaseClient: { from: (table: string) => any },
  user: { id: string; email?: string | null }
): Promise<boolean> {
  const { data, error } = await supabaseClient
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "bill_tracker")
    .limit(1);
  if (error) throw error;
  return Boolean(data && data.length > 0);
}

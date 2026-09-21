export async function userCanAccessBillTracker(
  supabaseClient: { from: (table: string) => any },
  userId: string
): Promise<boolean> {
  const { data, error } = await supabaseClient
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "bill_tracker"]);

  if (error) {
    throw error;
  }

  return Boolean(data && data.length > 0);
}

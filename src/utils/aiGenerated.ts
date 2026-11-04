/**
 * Toast text for a failed Regenerate on the AI suggestion or summary: which
 * bill, that the earlier text stays, and why it failed. The bill is named
 * because the run may end after the user has moved to another bill.
 */
export function regenerateFailureMessage(
  what: "suggestion" | "summary",
  error: Error | undefined,
  billLabel?: string
): string {
  const reason = error?.message?.trim();
  const bill = billLabel?.trim();
  return (
    `Could not regenerate the ${what}${bill ? ` for ${bill}` : ""}. The previous one is unchanged.` +
    (reason ? ` (${reason})` : "")
  );
}

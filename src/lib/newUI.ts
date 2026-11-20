/**
 * New UI testers (PIP-1565): emails listed in VITE_NEW_UI_EMAILS, comma-separated,
 * case-insensitive. Vite bakes the value in at build time, so changing the list
 * means editing the variable on the host and rebuilding. The list is readable in
 * the shipped JavaScript.
 */
export function newUIEmails(raw: string | undefined = import.meta.env.VITE_NEW_UI_EMAILS): string[] {
  return (raw ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

export function canSeeNewUI(user?: { email?: string | null } | null): boolean {
  const email = user?.email?.trim().toLowerCase();
  return Boolean(email) && newUIEmails().includes(email as string);
}

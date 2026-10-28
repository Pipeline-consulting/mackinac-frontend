// Rules and labels shared by the expert emails (assignment request and
// awareness flag). The form (src/data/bills.ts) keeps its own copy of the
// recipient list; change both together.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MACKINAC_EMAIL_DOMAIN = "mackinac.org";
const EXPERT_EMAIL_EXCEPTIONS = [
  "hassan@boostpanda.ai",
  "brian@pipeline.app",
  "i.saudshakeel@gmail.com",
] as const;

export function isAllowedExpertEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) return false;
  const at = normalized.lastIndexOf("@");
  if (at < 0) return false;
  if (normalized.slice(at + 1) === MACKINAC_EMAIL_DOMAIN) return true;
  return (EXPERT_EMAIL_EXCEPTIONS as readonly string[]).includes(normalized);
}

/**
 * Whether two addresses name the same person. Keep in step with flagBlock in
 * src/lib/expertFlags.ts, which the dialog uses to grey out the same experts.
 */
export function sameEmail(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  if (!a || !b) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** An exact, case-insensitive ilike pattern for a value (escapes % _ and \). */
export function exactIlike(value: string): string {
  return value.trim().replace(/[%_\\]/g, "\\$&");
}

export const STATUS_LABELS: Record<string, string> = {
  introduced: "Introduced",
  in_committee: "In Committee",
  committee_passed: "Committee Passed",
  passed_house: "Passed House",
  passed_senate: "Passed Senate",
  enrolled: "Enrolled",
  signed: "Signed",
  vetoed: "Vetoed",
  died: "Died",
};

export function resolveEmailBase(requested: unknown): string | null {
  const configuredRaw = Deno.env.get("APP_BASE_URL");
  const configured = configuredRaw ? configuredRaw.replace(/\/$/, "") : null;

  if (typeof requested === "string" && requested.trim()) {
    try {
      const origin = new URL(requested.trim()).origin;
      const host = new URL(origin).hostname;
      const isLocal = host === "localhost" || host === "127.0.0.1";
      const matchesProd =
        Boolean(configured) && new URL(configured).origin === origin;
      if (isLocal || matchesProd) {
        return origin;
      }
    } catch {
      // fall through
    }
  }

  return configured;
}

export function firstNameOf(fullName: string): string {
  const trimmed = fullName.trim();
  return trimmed.split(/\s+/)[0] || trimmed;
}

export function titleCase(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .split("_")
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

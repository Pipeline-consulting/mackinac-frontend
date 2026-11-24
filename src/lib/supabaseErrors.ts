/**
 * Only a table that does not exist yet reads as "nothing there". A broken
 * embed or a permission error must reach the page's error banner.
 */
export function isMissingTable(error: { code?: string }) {
  return error.code === "PGRST205" || error.code === "42P01";
}

/**
 * The primary sponsor's roster row (PIP-1560), a PostgREST computed
 * relationship on `bills`. The bill detail selects it; the feed looks the
 * page's sponsors up separately (`src/lib/sponsorLegislators.ts`).
 */
export const SPONSOR_LEGISLATOR_EMBED = "sponsor_legislator(chamber, district, party, hometown)";

/** How long a "roster migration missing" answer is trusted before trying again. */
const SPONSOR_LEGISLATOR_RETRY_MS = 5 * 60 * 1000;

/**
 * When the database last answered that the roster migration is missing (the
 * detail's embed: PGRST200; the feed's lookup: a missing table), shared so
 * neither sends a request that is sure to fail during that window. A tab picks
 * the fields up once the migration is applied.
 */
let sponsorLegislatorMissingAt = 0;

/**
 * The roster migration is not applied yet: PostgREST answers PGRST200 ("Could
 * not find a relationship between 'bills' and 'sponsor_legislator'"). The code
 * and the name must both match, so another error still reaches the page.
 */
export function isMissingSponsorLegislator(
  error: { message?: string; code?: string } | null | undefined
) {
  return (
    error?.code === "PGRST200" &&
    (error.message ?? "").toLowerCase().includes("sponsor_legislator")
  );
}

/** False for a few minutes after the database said the roster is missing. */
export function sponsorLegislatorAvailable(now = Date.now()) {
  return now - sponsorLegislatorMissingAt > SPONSOR_LEGISLATOR_RETRY_MS;
}

export function noteSponsorLegislatorMissing(now = Date.now()) {
  sponsorLegislatorMissingAt = now;
}

/**
 * A lookup by id that can never find a row: `.single()` matched nothing
 * (PGRST116), or the id is not a valid uuid (22P02). Retrying cannot help.
 */
export function isRowNotFound(error: { code?: string } | null | undefined) {
  return error?.code === "PGRST116" || error?.code === "22P02";
}

/**
 * The message an edge function sent with a non-2xx response. supabase-js
 * returns `data: null` for those and keeps the response on `error.context`,
 * so the function's own `{ error }` (e.g. "already flagged") has to be read
 * from there, or the user only sees "Edge Function returned a non-2xx status
 * code".
 */
export async function edgeFunctionErrorMessage(
  error: unknown,
  fallback: string
): Promise<string> {
  const context = (error as { context?: unknown } | null)?.context;
  if (context instanceof Response) {
    try {
      const body: unknown = await context.clone().json();
      const message =
        body && typeof body === "object" ? (body as { error?: unknown }).error : null;
      if (typeof message === "string" && message.trim()) return message.trim();
    } catch {
      // Not JSON (a gateway error page, say): fall through.
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

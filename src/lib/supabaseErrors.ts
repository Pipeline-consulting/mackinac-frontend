/**
 * Only a table that does not exist yet reads as "nothing there". A broken
 * embed or a permission error must reach the page's error banner.
 */
export function isMissingTable(error: { code?: string }) {
  return error.code === "PGRST205" || error.code === "42P01";
}

/** A database function whose migration has not run yet (PostgREST's cache, or Postgres itself). */
export function isMissingFunction(error: { code?: string }) {
  return error.code === "PGRST202" || error.code === "42883";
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

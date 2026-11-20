/**
 * Bearer-token fetch with one refresh-and-retry on 401.
 * Kept free of the Supabase client so it can be unit tested.
 */

export interface TokenSource {
  /** The current access token. Throws when there is no session. */
  current(): Promise<string>;
  /** A fresh access token, or null when the refresh failed. */
  refresh(): Promise<string | null>;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function withToken(init: RequestInit, token: string): RequestInit {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return { ...init, headers };
}

/**
 * Adds the Bearer token and keeps the caller's headers, body (including
 * FormData) and `signal`. On a 401 it refreshes the token once and retries;
 * a second 401, or a failed refresh, returns that 401 to the caller.
 */
export async function fetchWithTokenRetry(
  fetchImpl: FetchLike,
  input: string,
  init: RequestInit,
  tokens: TokenSource
): Promise<Response> {
  const response = await fetchImpl(input, withToken(init, await tokens.current()));
  if (response.status !== 401) {
    return response;
  }
  const refreshed = await tokens.refresh();
  if (!refreshed) {
    return response;
  }
  return fetchImpl(input, withToken(init, refreshed));
}

import { supabase } from './supabase';
import { fetchWithTokenRetry, type TokenSource } from './tokenRetry';

/**
 * Auth for the Railway Research API (PIP-1231).
 *
 * Every call must carry the signed-in user's Supabase access token.
 * The API uses the token's user id and rejects a `user_id` that does not match.
 */

const supabaseTokens: TokenSource = {
  async current() {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error('Not authenticated');
    }
    return session.access_token;
  },
  async refresh() {
    const { data, error } = await supabase.auth.refreshSession();
    return error ? null : data?.session?.access_token ?? null;
  },
};

/**
 * `fetch` for the Research API. Adds the Bearer token and keeps the caller's
 * headers, body (including FormData) and `signal`. On a 401 it refreshes the
 * session once and retries; a second 401 is returned to the caller.
 */
export function researchFetch(input: string, init: RequestInit = {}): Promise<Response> {
  return fetchWithTokenRetry(fetch, input, init, supabaseTokens);
}

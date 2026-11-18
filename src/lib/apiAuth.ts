import { supabase } from './supabase';

/**
 * Auth for the Railway Research API (PIP-1231).
 *
 * Every call must carry the signed-in user's Supabase access token.
 * The API uses the token's user id and rejects a `user_id` that does not match.
 */

async function accessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Not authenticated');
  }
  return session.access_token;
}

/** Headers for a Research API call: `extra` plus `Authorization: Bearer <token>`. */
export async function researchApiHeaders(
  extra: Record<string, string> = {}
): Promise<Record<string, string>> {
  return { ...extra, Authorization: `Bearer ${await accessToken()}` };
}

function withToken(init: RequestInit, token: string): RequestInit {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  return { ...init, headers };
}

/**
 * `fetch` for the Research API. Adds the Bearer token and keeps the caller's
 * headers, body (including FormData) and `signal`. On a 401 it refreshes the
 * session once and retries; a second 401 is returned to the caller.
 */
export async function researchFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const response = await fetch(input, withToken(init, await accessToken()));
  if (response.status !== 401) {
    return response;
  }

  const { data, error } = await supabase.auth.refreshSession();
  const refreshed = data?.session?.access_token;
  if (error || !refreshed) {
    return response;
  }
  return fetch(input, withToken(init, refreshed));
}

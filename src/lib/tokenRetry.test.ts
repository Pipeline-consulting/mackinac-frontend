import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchWithTokenRetry, type TokenSource } from "./tokenRetry.ts";

function tokens(current: string, refreshed: string | null) {
  const calls = { refresh: 0 };
  const source: TokenSource = {
    current: async () => current,
    refresh: async () => {
      calls.refresh += 1;
      return refreshed;
    },
  };
  return { source, calls };
}

function fakeFetch(statuses: number[]) {
  const seen: { url: string; auth: string | null; init: RequestInit }[] = [];
  const impl = async (url: string, init: RequestInit = {}) => {
    seen.push({ url, auth: new Headers(init.headers).get("Authorization"), init });
    return new Response(null, { status: statuses[seen.length - 1] });
  };
  return { impl, seen };
}

describe("fetchWithTokenRetry", () => {
  it("sends the token once and does not refresh on success", async () => {
    const { source, calls } = tokens("t1", "t2");
    const { impl, seen } = fakeFetch([200]);
    const response = await fetchWithTokenRetry(impl, "/x", {}, source);
    assert.equal(response.status, 200);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].auth, "Bearer t1");
    assert.equal(calls.refresh, 0);
  });

  it("does not refresh on 403 (wrong user) or 503 (auth outage)", async () => {
    for (const status of [403, 503]) {
      const { source, calls } = tokens("t1", "t2");
      const { impl, seen } = fakeFetch([status]);
      const response = await fetchWithTokenRetry(impl, "/x", {}, source);
      assert.equal(response.status, status);
      assert.equal(seen.length, 1);
      assert.equal(calls.refresh, 0);
    }
  });

  it("refreshes once on 401 and retries with the new token", async () => {
    const { source, calls } = tokens("old", "new");
    const { impl, seen } = fakeFetch([401, 200]);
    const body = new FormData();
    body.append("query", "hi");
    const signal = new AbortController().signal;
    const response = await fetchWithTokenRetry(
      impl,
      "/x",
      { method: "POST", body, signal, headers: { accept: "application/json" } },
      source
    );
    assert.equal(response.status, 200);
    assert.equal(calls.refresh, 1);
    assert.deepEqual(
      seen.map((s) => s.auth),
      ["Bearer old", "Bearer new"]
    );
    assert.equal(seen[1].init.body, body);
    assert.equal(seen[1].init.signal, signal);
    assert.equal(new Headers(seen[1].init.headers).get("accept"), "application/json");
  });

  it("returns the 401 when the refresh fails, without a retry", async () => {
    const { source, calls } = tokens("old", null);
    const { impl, seen } = fakeFetch([401]);
    const response = await fetchWithTokenRetry(impl, "/x", {}, source);
    assert.equal(response.status, 401);
    assert.equal(calls.refresh, 1);
    assert.equal(seen.length, 1);
  });

  it("retries only once when the new token also gets 401", async () => {
    const { source, calls } = tokens("old", "new");
    const { impl, seen } = fakeFetch([401, 401]);
    const response = await fetchWithTokenRetry(impl, "/x", {}, source);
    assert.equal(response.status, 401);
    assert.equal(calls.refresh, 1);
    assert.equal(seen.length, 2);
  });
});
